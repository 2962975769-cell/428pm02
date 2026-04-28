const app = getApp()
const util = require('../../../utils/util.js')

Page({
  data: {
    statusTabs: [
      { key: 'all', name: '全部', count: 0 },
      { key: 'pending_pay', name: '待付款', count: 0 },
      { key: 'pending_ship', name: '待发货', count: 0 },
      { key: 'pending_receive', name: '待收货', count: 0 },
      { key: 'completed', name: '已完成', count: 0 }
    ],
    currentTab: 0,
    orderList: [],
    loading: true,
    hasMore: true,
    page: 1,
    pageSize: 10
  },

  onLoad: function(options) {
    let currentTab = 0
    
    if (options.status) {
      const tabIndex = this.data.statusTabs.findIndex(tab => tab.key === options.status)
      if (tabIndex !== -1) {
        currentTab = tabIndex
      }
    }
    
    this.setData({ currentTab })
    this.initPage()
  },

  onShow: function() {
    this.refreshData()
  },

  onPullDownRefresh: function() {
    this.refreshData().then(() => {
      wx.stopPullDownRefresh()
    })
  },

  onReachBottom: function() {
    if (this.data.hasMore && !this.data.loading) {
      this.setData({ page: this.data.page + 1 })
      this.getOrderList()
    }
  },

  initPage: function() {
    this.setData({ loading: true })
    
    Promise.all([
      this.getOrderStats(),
      this.getOrderList()
    ]).then(() => {
      this.setData({ loading: false })
    }).catch(err => {
      console.error('初始化订单列表失败:', err)
      this.setData({ loading: false })
    })
  },

  refreshData: function() {
    this.setData({
      page: 1,
      orderList: [],
      hasMore: true
    })
    
    return Promise.all([
      this.getOrderStats(),
      this.getOrderList()
    ])
  },

  getOrderStats: function() {
    return new Promise((resolve, reject) => {
      const userInfo = app.globalData.userInfo
      
      if (!userInfo) {
        resolve()
        return
      }

      const db = wx.cloud.database()
      const _ = db.command
      
      const statusKeys = ['pending_pay', 'pending_ship', 'pending_receive', 'completed']
      
      Promise.all(
        statusKeys.map(status => 
          db.collection('orders')
            .where({
              userId: userInfo._id,
              status
            })
            .count()
        )
      ).then(results => {
        const statusTabs = this.data.statusTabs.map((tab, index) => {
          if (index === 0) {
            const total = results.reduce((sum, r) => sum + r.total, 0)
            return { ...tab, count: total }
          }
          return { ...tab, count: results[index - 1].total }
        })
        
        this.setData({ statusTabs })
        resolve()
      }).catch(err => {
        console.error('获取订单统计失败:', err)
        resolve()
      })
    })
  },

  getOrderList: function() {
    return new Promise((resolve, reject) => {
      const userInfo = app.globalData.userInfo
      
      if (!userInfo) {
        this.setData({ loading: false })
        resolve()
        return
      }

      this.setData({ loading: true })

      wx.cloud.callFunction({
        name: 'order',
        data: {
          action: 'list',
          data: {
            status: this.data.statusTabs[this.data.currentTab].key === 'all' 
              ? 'all' 
              : this.data.statusTabs[this.data.currentTab].key,
            page: this.data.page,
            pageSize: this.data.pageSize
          }
        }
      }).then(res => {
        if (res.result.code === 0) {
          const data = res.result.data
          const newOrders = data.list.map(order => ({
            ...order,
            statusText: this.getStatusText(order.status),
            statusColor: this.getStatusColor(order.status)
          }))
          
          this.setData({
            orderList: this.data.page === 1 
              ? newOrders 
              : [...this.data.orderList, ...newOrders],
            hasMore: data.hasMore,
            loading: false
          })
          
          resolve()
        } else {
          console.error('获取订单列表失败:', res.result.message)
          this.setData({ loading: false })
          reject(new Error(res.result.message))
        }
      }).catch(err => {
        console.error('获取订单列表失败:', err)
        this.setData({ loading: false })
        reject(err)
      })
    })
  },

  getStatusText: function(status) {
    const statusMap = {
      'pending_pay': '待付款',
      'pending_ship': '待发货',
      'pending_receive': '待收货',
      'completed': '已完成',
      'cancelled': '已取消',
      'after_sale': '售后中'
    }
    return statusMap[status] || status
  },

  getStatusColor: function(status) {
    const colorMap = {
      'pending_pay': '#ff6b6b',
      'pending_ship': '#faad14',
      'pending_receive': '#1890ff',
      'completed': '#52c41a',
      'cancelled': '#999999',
      'after_sale': '#ff4d4f'
    }
    return colorMap[status] || '#666666'
  },

  switchTab: function(e) {
    const index = e.currentTarget.dataset.index
    
    if (index === this.data.currentTab) return
    
    this.setData({
      currentTab: index,
      page: 1,
      orderList: [],
      hasMore: true
    })
    
    this.getOrderList()
  },

  goToDetail: function(e) {
    const orderId = e.currentTarget.dataset.id
    util.navigateTo(`/pages/order/detail/detail?id=${orderId}`)
  },

  cancelOrder: function(e) {
    const orderId = e.currentTarget.dataset.id
    const index = e.currentTarget.dataset.index
    
    util.showModal('提示', '确定要取消订单吗？').then(confirm => {
      if (!confirm) return
      
      util.showLoading('取消中...')
      
      wx.cloud.callFunction({
        name: 'order',
        data: {
          action: 'cancel',
          data: {
            orderId,
            reason: '用户主动取消'
          }
        }
      }).then(res => {
        util.hideLoading()
        
        if (res.result.code === 0) {
          util.showToast('订单已取消', 'success')
          this.refreshData()
        } else {
          util.showToast(res.result.message || '取消失败')
        }
      }).catch(err => {
        util.hideLoading()
        console.error('取消订单失败:', err)
        util.showToast('取消失败')
      })
    })
  },

  payOrder: function(e) {
    const orderId = e.currentTarget.dataset.id
    util.navigateTo(`/pages/order/pay/pay?orderId=${orderId}`)
  },

  confirmReceive: function(e) {
    const orderId = e.currentTarget.dataset.id
    
    util.showModal('提示', '确定已收到商品吗？').then(confirm => {
      if (!confirm) return
      
      util.showLoading('确认中...')
      
      wx.cloud.callFunction({
        name: 'order',
        data: {
          action: 'confirmReceive',
          data: { orderId }
        }
      }).then(res => {
        util.hideLoading()
        
        if (res.result.code === 0) {
          util.showToast('确认收货成功', 'success')
          this.refreshData()
        } else {
          util.showToast(res.result.message || '操作失败')
        }
      }).catch(err => {
        util.hideLoading()
        console.error('确认收货失败:', err)
        util.showToast('操作失败')
      })
    })
  },

  applyAfterSale: function(e) {
    const orderId = e.currentTarget.dataset.id
    util.navigateTo(`/pages/after-sale/apply/apply?orderId=${orderId}`)
  },

  contactService: function() {
    util.showToast('联系客服功能开发中')
  }
})
