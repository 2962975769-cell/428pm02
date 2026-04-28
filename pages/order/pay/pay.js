const app = getApp()
const util = require('../../../utils/util.js')

Page({
  data: {
    orderId: '',
    order: null,
    goodsList: [],
    payMethods: [
      {
        id: 'wechat',
        name: '微信支付',
        icon: '/images/icon/wechat-pay.png',
        selected: true
      },
      {
        id: 'balance',
        name: '余额支付',
        icon: '/images/icon/balance-pay.png',
        selected: false
      }
    ],
    selectedMethod: 'wechat',
    userBalance: 0,
    loading: true,
    paying: false
  },

  onLoad: function(options) {
    if (options.orderId) {
      this.setData({ orderId: options.orderId })
    }
    this.initPage()
  },

  initPage: async function() {
    this.setData({ loading: true })
    
    try {
      await Promise.all([
        this.getOrderDetail(),
        this.getUserBalance()
      ])
    } catch (err) {
      console.error('初始化支付页失败:', err)
      util.showToast('加载失败')
    } finally {
      this.setData({ loading: false })
    }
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
          this.setData({ 
            order,
            goodsList: order.items || []
          })
          resolve(order)
        } else {
          util.showToast(res.result.message || '获取订单失败')
          reject(new Error(res.result.message))
        }
      }).catch(err => {
        console.error('获取订单详情失败:', err)
        reject(err)
      })
    })
  },

  getUserBalance: function() {
    return new Promise((resolve, reject) => {
      const userInfo = app.globalData.userInfo
      
      if (!userInfo) {
        resolve(0)
        return
      }

      const db = wx.cloud.database()
      db.collection('users')
        .doc(userInfo._id)
        .get()
        .then(res => {
          const balance = res.data.balance || 0
          this.setData({ userBalance: balance })
          resolve(balance)
        })
        .catch(err => {
          console.error('获取用户余额失败:', err)
          resolve(0)
        })
    })
  },

  selectPayMethod: function(e) {
    const methodId = e.currentTarget.dataset.id
    
    const payMethods = this.data.payMethods.map(method => ({
      ...method,
      selected: method.id === methodId
    }))
    
    this.setData({ 
      payMethods,
      selectedMethod: methodId
    })
  },

  payOrder: function() {
    if (this.data.paying) return
    
    if (!this.data.order) {
      util.showToast('订单信息异常')
      return
    }
    
    if (this.data.order.status !== 'pending_pay') {
      util.showToast('订单状态异常')
      return
    }
    
    this.setData({ paying: true })
    util.showLoading('支付中...')

    if (this.data.selectedMethod === 'wechat') {
      this.wechatPay()
    } else if (this.data.selectedMethod === 'balance') {
      this.balancePay()
    }
  },

  wechatPay: function() {
    wx.cloud.callFunction({
      name: 'payment',
      data: {
        action: 'createOrder',
        data: {
          orderId: this.data.orderId,
          amount: this.data.order.payAmount,
          description: `订单${this.data.order.orderNo}`
        }
      }
    }).then(res => {
      if (res.result.code === 0) {
        const paymentParams = res.result.data
        
        wx.requestPayment({
          timeStamp: paymentParams.timeStamp,
          nonceStr: paymentParams.nonceStr,
          package: paymentParams.package,
          signType: paymentParams.signType,
          paySign: paymentParams.paySign,
          success: (payRes) => {
            this.confirmPayment()
          },
          fail: (payErr) => {
            util.hideLoading()
            this.setData({ paying: false })
            if (payErr.errMsg.indexOf('cancel') === -1) {
              util.showToast('支付失败')
            }
          }
        })
      } else {
        util.hideLoading()
        this.setData({ paying: false })
        util.showToast(res.result.message || '创建支付订单失败')
      }
    }).catch(err => {
      util.hideLoading()
      this.setData({ paying: false })
      console.error('创建支付订单失败:', err)
      util.showToast('支付失败')
    })
  },

  balancePay: function() {
    if (this.data.userBalance < this.data.order.payAmount) {
      util.hideLoading()
      this.setData({ paying: false })
      util.showToast('余额不足')
      return
    }

    wx.cloud.callFunction({
      name: 'payment',
      data: {
        action: 'balancePay',
        data: {
          orderId: this.data.orderId
        }
      }
    }).then(res => {
      util.hideLoading()
      this.setData({ paying: false })
      
      if (res.result.code === 0) {
        this.showPaySuccess()
      } else {
        util.showToast(res.result.message || '支付失败')
      }
    }).catch(err => {
      util.hideLoading()
      this.setData({ paying: false })
      console.error('余额支付失败:', err)
      util.showToast('支付失败')
    })
  },

  confirmPayment: function() {
    wx.cloud.callFunction({
      name: 'order',
      data: {
        action: 'pay',
        data: {
          orderId: this.data.orderId,
          paymentMethod: 'wechat'
        }
      }
    }).then(res => {
      util.hideLoading()
      this.setData({ paying: false })
      
      if (res.result.code === 0) {
        this.showPaySuccess()
      } else {
        util.showToast(res.result.message || '支付确认失败')
      }
    }).catch(err => {
      util.hideLoading()
      this.setData({ paying: false })
      console.error('支付确认失败:', err)
      util.showToast('支付确认失败')
    })
  },

  showPaySuccess: function() {
    util.showToast('支付成功', 'success')
    
    setTimeout(() => {
      util.redirectTo(`/pages/order/detail/detail?id=${this.data.orderId}`)
    }, 1500)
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
          setTimeout(() => {
            util.switchTab('/pages/user/user')
          }, 1500)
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

  goToOrderList: function() {
    util.redirectTo('/pages/order/list/list')
  }
})
