const app = getApp()
const util = require('../../utils/util.js')

Page({
  data: {
    userInfo: null,
    isMerchant: false,
    isDistributor: false,
    orderStats: {
      pendingPay: 0,
      pendingShip: 0,
      pendingReceive: 0,
      pendingReview: 0,
      afterSale: 0
    },
    menuItems: [
      {
        title: '我的订单',
        icon: '/images/icon/order.png',
        path: '/pages/order/list/list'
      },
      {
        title: '我的收藏',
        icon: '/images/icon/favorite.png',
        path: '/pages/favorite/favorite'
      },
      {
        title: '收货地址',
        icon: '/images/icon/address.png',
        path: '/pages/address/list/list'
      },
      {
        title: '我的积分',
        icon: '/images/icon/points.png',
        path: '/pages/points/points'
      },
      {
        title: '我的优惠券',
        icon: '/images/icon/coupon.png',
        path: '/pages/coupon/list/list'
      }
    ],
    distributionItems: [
      {
        title: '分销中心',
        icon: '/images/icon/distribution.png',
        path: '/pages/distribution/index/index'
      },
      {
        title: '我的团队',
        icon: '/images/icon/team.png',
        path: '/pages/distribution/team/team'
      },
      {
        title: '佣金明细',
        icon: '/images/icon/commission.png',
        path: '/pages/distribution/commission/commission'
      },
      {
        title: '提现记录',
        icon: '/images/icon/withdraw.png',
        path: '/pages/distribution/withdraw/withdraw'
      }
    ],
    merchantItems: [
      {
        title: '商家中心',
        icon: '/images/icon/merchant.png',
        path: '/pages/merchant/index/index'
      },
      {
        title: '商品管理',
        icon: '/images/icon/goods-manage.png',
        path: '/pages/merchant/goods/manage/manage'
      },
      {
        title: '订单管理',
        icon: '/images/icon/order-manage.png',
        path: '/pages/merchant/orders/orders'
      },
      {
        title: '数据统计',
        icon: '/images/icon/stats.png',
        path: '/pages/merchant/stats/stats'
      }
    ],
    systemItems: [
      {
        title: '联系客服',
        icon: '/images/icon/service.png',
        action: 'contactService'
      },
      {
        title: '意见反馈',
        icon: '/images/icon/feedback.png',
        path: '/pages/feedback/feedback'
      },
      {
        title: '设置',
        icon: '/images/icon/settings.png',
        path: '/pages/settings/settings'
      }
    ]
  },

  onLoad: function(options) {
    this.loadUserInfo()
  },

  onShow: function() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({
        selected: 3
      })
    }
    
    this.loadUserInfo()
    this.loadOrderStats()
  },

  onPullDownRefresh: function() {
    Promise.all([
      this.loadUserInfo(),
      this.loadOrderStats()
    ]).then(() => {
      wx.stopPullDownRefresh()
    })
  },

  loadUserInfo: function() {
    return new Promise((resolve, reject) => {
      const userInfo = app.globalData.userInfo
      
      if (userInfo) {
        this.setData({
          userInfo,
          isMerchant: app.globalData.isMerchant,
          isDistributor: userInfo.isDistributor
        })
        resolve(userInfo)
      } else {
        const storedUser = wx.getStorageSync('userInfo')
        if (storedUser) {
          this.setData({
            userInfo: storedUser,
            isMerchant: storedUser.role === 'merchant',
            isDistributor: storedUser.isDistributor
          })
          resolve(storedUser)
        } else {
          this.setData({ userInfo: null })
          resolve(null)
        }
      }
    })
  },

  loadOrderStats: function() {
    return new Promise((resolve, reject) => {
      const userInfo = this.data.userInfo
      
      if (!userInfo) {
        resolve(null)
        return
      }
      
      const db = wx.cloud.database()
      const _ = db.command
      
      Promise.all([
        db.collection('orders').where({ 
          userId: userInfo._id,
          status: 'pending_pay'
        }).count(),
        db.collection('orders').where({ 
          userId: userInfo._id,
          status: 'pending_ship'
        }).count(),
        db.collection('orders').where({ 
          userId: userInfo._id,
          status: 'pending_receive'
        }).count(),
        db.collection('orders').where({ 
          userId: userInfo._id,
          status: 'completed'
        }).count(),
        db.collection('after_sales').where({ 
          userId: userInfo._id,
          status: _.neq('completed')
        }).count()
      ]).then(results => {
        this.setData({
          orderStats: {
            pendingPay: results[0].total,
            pendingShip: results[1].total,
            pendingReceive: results[2].total,
            pendingReview: results[3].total,
            afterSale: results[4].total
          }
        })
        resolve(this.data.orderStats)
      }).catch(err => {
        console.error('获取订单统计失败:', err)
        reject(err)
      })
    })
  },

  goToLogin: function() {
    util.showLoading('登录中...')
    
    app.login().then(userInfo => {
      util.hideLoading()
      this.setData({
        userInfo,
        isMerchant: app.globalData.isMerchant,
        isDistributor: userInfo.isDistributor
      })
      this.loadOrderStats()
    }).catch(err => {
      util.hideLoading()
      util.showToast('登录失败')
    })
  },

  goToOrderList: function(e) {
    const status = e.currentTarget.dataset.status
    if (status) {
      util.navigateTo(`/pages/order/list/list?status=${status}`)
    } else {
      util.navigateTo('/pages/order/list/list')
    }
  },

  goToPage: function(e) {
    const path = e.currentTarget.dataset.path
    if (path) {
      util.navigateTo(path)
    }
  },

  callAction: function(e) {
    const action = e.currentTarget.dataset.action
    if (this[action]) {
      this[action]()
    }
  },

  contactService: function() {
    util.showToast('联系客服功能开发中')
  },

  becomeDistributor: function() {
    const userInfo = this.data.userInfo
    if (!userInfo) {
      util.showToast('请先登录')
      return
    }
    
    util.navigateTo('/pages/distribution/apply/apply')
  },

  goToMerchant: function() {
    const userInfo = this.data.userInfo
    if (!userInfo) {
      util.showToast('请先登录')
      return
    }
    
    if (userInfo.role !== 'merchant') {
      util.showToast('您没有商家权限')
      return
    }
    
    util.navigateTo('/pages/merchant/index/index')
  },

  logout: function() {
    util.showModal('提示', '确定要退出登录吗？').then(confirm => {
      if (confirm) {
        app.logout()
        this.setData({
          userInfo: null,
          isMerchant: false,
          isDistributor: false
        })
        util.showToast('已退出登录', 'success')
      }
    })
  }
})
