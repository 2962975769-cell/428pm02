const app = getApp()
const util = require('../../../utils/util.js')

Page({
  data: {
    orderId: '',
    order: null,
    goodsList: [],
    loading: true,
    statusText: '',
    statusColor: '',
    statusSteps: [],
    canCancel: false,
    canPay: false,
    canReceive: false,
    canAfterSale: false
  },

  onLoad: function(options) {
    if (options.id) {
      this.setData({ orderId: options.id })
    }
    this.initPage()
  },

  onShow: function() {
    this.getOrderDetail()
  },

  initPage: function() {
    this.setData({ loading: true })
    this.getOrderDetail().finally(() => {
      this.setData({ loading: false })
    })
  },

  getOrderDetail: function() {
    return new Promise((resolve, reject) => {
      wx.cloud.callFunction({
        name: 'order',
        data: {
          action: 'detail',
          data: {
            orderId: this.data.orderId
          }
        }
      }).then(res => {
        if (res.result.code === 0) {
          const order = res.result.data
          const statusText = this.getStatusText(order.status)
          const statusColor = this.getStatusColor(order.status)
          const statusSteps = this.getStatusSteps(order)
          
          const canCancel = order.status === 'pending_pay'
          const canPay = order.status === 'pending_pay'
          const canReceive = order.status === 'pending_receive'
          const canAfterSale = order.status === 'completed'
          
          this.setData({
            order,
            goodsList: order.items || [],
            statusText,
            statusColor,
            statusSteps,
            canCancel,
            canPay,
            canReceive,
            canAfterSale
          })
          
          resolve(order)
        } else {
          util.showToast(res.result.message || '获取订单失败')
          reject(new Error(res.result.message))
        }
      }).catch(err => {
        console.error('获取订单详情失败:', err)
        util.showToast('获取订单失败')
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

  getStatusSteps: function(order) {
    const steps = [
      { key: 'create', text: '提交订单', done: true, time: order.createTime },
      { key: 'pay', text: '支付订单', done: order.payStatus === 'paid', time: order.payTime },
      { key: 'ship', text: '商家发货', done: order.shipStatus === 'shipped', time: order.shipTime },
      { key: 'receive', text: '确认收货', done: order.status === 'completed', time: order.receiveTime },
      { key: 'complete', text: '订单完成', done: order.status === 'completed', time: order.completeTime }
    ]
    
    return steps
  },

  cancelOrder: function() {
    util.showModal('提示', '确定要取消订单吗？').then(confirm => {
      if (!confirm) return
      
      util.showLoading('取消中...')
      
      wx.cloud.callFunction({
        name: 'order',
        data: {
          action: 'cancel',
          data: {
            orderId: this.data.orderId,
            reason: '用户主动取消'
          }
        }
      }).then(res => {
        util.hideLoading()
        
        if (res.result.code === 0) {
          util.showToast('订单已取消', 'success')
          this.getOrderDetail()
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

  payOrder: function() {
    util.navigateTo(`/pages/order/pay/pay?orderId=${this.data.orderId}`)
  },

  confirmReceive: function() {
    util.showModal('提示', '确定已收到商品吗？').then(confirm => {
      if (!confirm) return
      
      util.showLoading('确认中...')
      
      wx.cloud.callFunction({
        name: 'order',
        data: {
          action: 'confirmReceive',
          data: { orderId: this.data.orderId }
        }
      }).then(res => {
        util.hideLoading()
        
        if (res.result.code === 0) {
          util.showToast('确认收货成功', 'success')
          this.getOrderDetail()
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

  applyAfterSale: function() {
    util.navigateTo(`/pages/after-sale/apply/apply?orderId=${this.data.orderId}`)
  },

  goToGoodsDetail: function(e) {
    const goodsId = e.currentTarget.dataset.id
    util.navigateTo(`/pages/goods/detail/detail?id=${goodsId}`)
  },

  contactService: function() {
    util.showToast('联系客服功能开发中')
  },

  copyOrderNo: function() {
    if (this.data.order && this.data.order.orderNo) {
      wx.setClipboardData({
        data: this.data.order.orderNo,
        success: () => {
          util.showToast('订单号已复制', 'success')
        }
      })
    }
  },

  shareOrder: function() {
    util.showToast('分享功能开发中')
  },

  onShareAppMessage: function() {
    const order = this.data.order
    return {
      title: order ? `订单${order.orderNo}` : '我的订单',
      path: `/pages/order/detail/detail?id=${this.data.orderId}`
    }
  }
})
