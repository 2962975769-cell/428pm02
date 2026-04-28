const app = getApp()
const util = require('../../../utils/util.js')

Page({
  data: {
    commissionList: [],
    stats: {
      totalIncome: 0,
      pendingIncome: 0,
      settledIncome: 0
    },
    currentStatus: '',
    loading: true,
    hasMore: true,
    page: 1,
    pageSize: 20
  },

  onLoad: function(options) {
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
      this.getCommissionList()
    }
  },

  initPage: function() {
    this.setData({ loading: true })
    
    Promise.all([
      this.getCommissionStats(),
      this.getCommissionList()
    ]).then(() => {
      this.setData({ loading: false })
    }).catch(err => {
      console.error('初始化佣金页面失败:', err)
      this.setData({ loading: false })
    })
  },

  refreshData: function() {
    this.setData({
      page: 1,
      commissionList: [],
      hasMore: true
    })
    
    return Promise.all([
      this.getCommissionStats(),
      this.getCommissionList()
    ])
  },

  getCommissionStats: function() {
    return new Promise((resolve, reject) => {
      const userInfo = app.globalData.userInfo
      
      if (!userInfo) {
        resolve()
        return
      }

      const db = wx.cloud.database()
      const _ = db.command
      
      Promise.all([
        db.collection('commissions').where({
          distributorId: userInfo._id
        }).count(),
        db.collection('commissions').where({
          distributorId: userInfo._id,
          status: 'pending'
        }).count(),
        db.collection('commissions').where({
          distributorId: userInfo._id,
          status: 'settled'
        }).count()
      ]).then(results => {
        this.setData({
          stats: {
            totalIncome: results[0].total,
            pendingIncome: results[1].total,
            settledIncome: results[2].total
          }
        })
        resolve()
      }).catch(err => {
        console.error('获取佣金统计失败:', err)
        resolve()
      })
    })
  },

  getCommissionList: function() {
    return new Promise((resolve, reject) => {
      this.setData({ loading: true })

      wx.cloud.callFunction({
        name: 'distribution',
        data: {
          action: 'getCommissions',
          data: {
            page: this.data.page,
            pageSize: this.data.pageSize,
            status: this.data.currentStatus || undefined
          }
        }
      }).then(res => {
        if (res.result.code === 0) {
          const data = res.result.data
          const newCommissions = data.list.map(item => ({
            ...item,
            statusText: this.getStatusText(item.status),
            statusColor: this.getStatusColor(item.status)
          }))
          
          this.setData({
            commissionList: this.data.page === 1 
              ? newCommissions 
              : [...this.data.commissionList, ...newCommissions],
            hasMore: data.hasMore,
            loading: false
          })
          
          resolve()
        } else {
          console.error('获取佣金列表失败:', res.result.message)
          this.setData({ loading: false })
          reject(new Error(res.result.message))
        }
      }).catch(err => {
        console.error('获取佣金列表失败:', err)
        this.setData({ loading: false })
        reject(err)
      })
    })
  },

  getStatusText: function(status) {
    const statusMap = {
      'pending': '待结算',
      'settled': '已结算',
      'withdrawn': '已提现'
    }
    return statusMap[status] || status
  },

  getStatusColor: function(status) {
    const colorMap = {
      'pending': '#faad14',
      'settled': '#52c41a',
      'withdrawn': '#1890ff'
    }
    return colorMap[status] || '#666666'
  },

  switchStatus: function(e) {
    const status = e.currentTarget.dataset.status
    
    if (status === this.data.currentStatus) return
    
    this.setData({
      currentStatus: status,
      page: 1,
      commissionList: [],
      hasMore: true
    })
    
    this.getCommissionList()
  },

  goToOrderDetail: function(e) {
    const orderId = e.currentTarget.dataset.orderId
    util.navigateTo(`/pages/order/detail/detail?id=${orderId}`)
  },

  applyWithdraw: function() {
    const userInfo = app.globalData.userInfo
    if (!userInfo) {
      util.showToast('请先登录')
      return
    }
    
    if (userInfo.availableCommission < 100) {
      util.showToast('最低提现金额为100元')
      return
    }
    
    util.navigateTo('/pages/distribution/withdraw/apply/apply')
  }
})
