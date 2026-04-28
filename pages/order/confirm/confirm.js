const app = getApp()
const util = require('../../../utils/util.js')

Page({
  data: {
    goodsList: [],
    address: null,
    coupons: [],
    selectedCoupon: null,
    totalAmount: 0,
    discountAmount: 0,
    freight: 0,
    payAmount: 0,
    pointsUsed: 0,
    pointsEarned: 0,
    userPoints: 0,
    remark: '',
    loading: true,
    submitting: false
  },

  onLoad: function(options) {
    this.initPage()
  },

  onShow: function() {
    this.loadAddress()
  },

  initPage: async function() {
    this.setData({ loading: true })
    
    try {
      const goodsList = wx.getStorageSync('orderGoods') || []
      
      if (goodsList.length === 0) {
        util.showToast('请选择要购买的商品')
        setTimeout(() => {
          util.navigateBack()
        }, 1500)
        return
      }

      let totalAmount = 0
      goodsList.forEach(item => {
        totalAmount += item.price * item.quantity
      })

      const pointsEarned = Math.floor(totalAmount / 10)

      this.setData({
        goodsList,
        totalAmount,
        payAmount: totalAmount,
        pointsEarned,
        loading: false
      })

      await Promise.all([
        this.loadAddress(),
        this.loadCoupons(),
        this.loadUserPoints()
      ])
    } catch (err) {
      console.error('初始化订单确认页失败:', err)
      util.showToast('加载失败')
      this.setData({ loading: false })
    }
  },

  loadAddress: function() {
    return new Promise((resolve, reject) => {
      const userInfo = app.globalData.userInfo
      
      if (!userInfo) {
        resolve(null)
        return
      }

      const db = wx.cloud.database()
      db.collection('addresses')
        .where({ 
          userId: userInfo._id,
          isDefault: true
        })
        .get()
        .then(res => {
          let address = null
          if (res.data.length > 0) {
            address = res.data[0]
          } else {
            db.collection('addresses')
              .where({ userId: userInfo._id })
              .orderBy('createTime', 'desc')
              .limit(1)
              .get()
              .then(res2 => {
                if (res2.data.length > 0) {
                  address = res2.data[0]
                  this.setData({ address })
                }
              })
          }
          this.setData({ address })
          resolve(address)
        })
        .catch(err => {
          console.error('获取地址失败:', err)
          resolve(null)
        })
    })
  },

  loadCoupons: function() {
    return new Promise((resolve, reject) => {
      const userInfo = app.globalData.userInfo
      
      if (!userInfo) {
        resolve([])
        return
      }

      const db = wx.cloud.database()
      const _ = db.command
      
      const now = new Date()
      db.collection('user_coupons')
        .where({
          userId: userInfo._id,
          status: 'unused',
          expireTime: _.gt(now)
        })
        .get()
        .then(res => {
          const coupons = res.data
          this.setData({ coupons })
          resolve(coupons)
        })
        .catch(err => {
          console.error('获取优惠券失败:', err)
          resolve([])
        })
    })
  },

  loadUserPoints: function() {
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
          const points = res.data.points || 0
          this.setData({ userPoints: points })
          resolve(points)
        })
        .catch(err => {
          console.error('获取用户积分失败:', err)
          resolve(0)
        })
    })
  },

  goToAddressList: function() {
    util.navigateTo('/pages/address/list/list?select=1')
  },

  selectCoupon: function(e) {
    const index = e.currentTarget.dataset.index
    const coupon = this.data.coupons[index]
    
    if (this.data.selectedCoupon && this.data.selectedCoupon._id === coupon._id) {
      this.setData({ 
        selectedCoupon: null,
        discountAmount: 0
      })
    } else {
      const canUse = this.checkCouponCanUse(coupon)
      if (!canUse) {
        util.showToast('优惠券不满足使用条件')
        return
      }
      
      let discountAmount = 0
      if (coupon.type === 'fixed') {
        discountAmount = coupon.amount
      } else if (coupon.type === 'discount') {
        discountAmount = Math.floor(this.data.totalAmount * (1 - coupon.discount / 10) * 100) / 100
      }
      
      this.setData({ 
        selectedCoupon: coupon,
        discountAmount
      })
    }
    
    this.calculatePayAmount()
  },

  checkCouponCanUse: function(coupon) {
    if (coupon.minAmount && this.data.totalAmount < coupon.minAmount) {
      return false
    }
    return true
  },

  onPointsInput: function(e) {
    let points = parseInt(e.detail.value) || 0
    
    if (points < 0) points = 0
    if (points > this.data.userPoints) points = this.data.userPoints
    
    const maxPointsToUse = Math.floor(this.data.totalAmount * 100)
    if (points > maxPointsToUse) points = maxPointsToUse
    
    this.setData({ pointsUsed: points })
    this.calculatePayAmount()
  },

  onRemarkInput: function(e) {
    this.setData({ remark: e.detail.value })
  },

  calculatePayAmount: function() {
    const pointsDeduction = this.data.pointsUsed / 100
    let payAmount = this.data.totalAmount - this.data.discountAmount - pointsDeduction
    
    if (payAmount < 0) payAmount = 0
    
    this.setData({ payAmount })
  },

  submitOrder: function() {
    if (this.data.submitting) return
    
    if (!this.data.address) {
      util.showToast('请选择收货地址')
      return
    }
    
    if (this.data.payAmount <= 0) {
      util.showToast('订单金额异常')
      return
    }
    
    const userInfo = app.globalData.userInfo
    if (!userInfo) {
      util.showToast('请先登录')
      return
    }
    
    this.setData({ submitting: true })
    util.showLoading('提交订单中...')

    const distributorId = this.getDistributorId()

    wx.cloud.callFunction({
      name: 'order',
      data: {
        action: 'create',
        data: {
          goodsList: this.data.goodsList,
          address: this.data.address,
          remark: this.data.remark,
          couponId: this.data.selectedCoupon ? this.data.selectedCoupon._id : '',
          distributorId: distributorId,
          pointsUsed: this.data.pointsUsed
        }
      }
    }).then(res => {
      util.hideLoading()
      
      if (res.result.code === 0) {
        const orderId = res.result.data.orderId
        
        const cart = wx.getStorageSync('cart') || []
        const goodsIds = this.data.goodsList.map(item => item._id)
        const newCart = cart.filter(item => !goodsIds.includes(item._id))
        wx.setStorageSync('cart', newCart)
        app.updateCartCount()
        
        wx.removeStorageSync('orderGoods')
        
        util.navigateTo(`/pages/order/pay/pay?orderId=${orderId}`)
      } else {
        util.showToast(res.result.message || '提交失败')
      }
    }).catch(err => {
      util.hideLoading()
      console.error('提交订单失败:', err)
      util.showToast('提交失败')
    }).finally(() => {
      this.setData({ submitting: false })
    })
  },

  getDistributorId: function() {
    const userInfo = app.globalData.userInfo
    
    if (userInfo && userInfo.parentDistributorId) {
      return userInfo.parentDistributorId
    }
    
    const referrerId = wx.getStorageSync('referrerDistributorId')
    if (referrerId) {
      return referrerId
    }
    
    return ''
  }
})
