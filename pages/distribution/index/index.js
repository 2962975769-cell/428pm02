const app = getApp()
const util = require('../../../utils/util.js')

Page({
  data: {
    userInfo: null,
    distributorInfo: null,
    stats: {
      totalCommission: 0,
      availableCommission: 0,
      pendingCommission: 0,
      teamCount: 0,
      todayOrders: 0,
      todayCommission: 0
    },
    loading: true,
    isDistributor: false
  },

  onLoad: function(options) {
    this.initPage()
  },

  onShow: function() {
    this.initPage()
  },

  onPullDownRefresh: function() {
    this.initPage().then(() => {
      wx.stopPullDownRefresh()
    })
  },

  initPage: function() {
    this.setData({ loading: true })
    
    const userInfo = app.globalData.userInfo
    
    if (!userInfo) {
      util.showToast('请先登录')
      setTimeout(() => {
        util.navigateBack()
      }, 1500)
      this.setData({ loading: false })
      return Promise.resolve()
    }
    
    this.setData({ userInfo })

    return Promise.all([
      this.getDistributorInfo(),
      this.getDistributorStats()
    ]).then(() => {
      this.setData({ loading: false })
    }).catch(err => {
      console.error('初始化分销中心失败:', err)
      this.setData({ loading: false })
    })
  },

  getDistributorInfo: function() {
    return new Promise((resolve, reject) => {
      wx.cloud.callFunction({
        name: 'distribution',
        data: {
          action: 'getInfo',
          data: {}
        }
      }).then(res => {
        if (res.result.code === 0) {
          const info = res.result.data
          this.setData({ 
            distributorInfo: info,
            isDistributor: info.isDistributor
          })
          resolve(info)
        } else {
          reject(new Error(res.result.message))
        }
      }).catch(err => {
        console.error('获取分销商信息失败:', err)
        reject(err)
      })
    })
  },

  getDistributorStats: function() {
    return new Promise((resolve, reject) => {
      wx.cloud.callFunction({
        name: 'distribution',
        data: {
          action: 'getStats',
          data: {}
        }
      }).then(res => {
        if (res.result.code === 0) {
          const stats = res.result.data
          this.setData({ stats })
          resolve(stats)
        } else {
          reject(new Error(res.result.message))
        }
      }).catch(err => {
        console.error('获取分销统计失败:', err)
        reject(err)
      })
    })
  },

  applyDistributor: function() {
    util.navigateTo('/pages/distribution/apply/apply')
  },

  goToTeam: function() {
    util.navigateTo('/pages/distribution/team/team')
  },

  goToCommission: function() {
    util.navigateTo('/pages/distribution/commission/commission')
  },

  goToWithdraw: function() {
    util.navigateTo('/pages/distribution/withdraw/withdraw')
  },

  applyWithdraw: function() {
    if (this.data.stats.availableCommission < 100) {
      util.showToast('最低提现金额为100元')
      return
    }
    
    util.navigateTo('/pages/distribution/withdraw/apply/apply')
  },

  generateShareCode: function() {
    util.showToast('生成分享码功能开发中')
  },

  shareGoods: function() {
    util.navigateTo('/pages/goods/list/list')
  },

  sharePoster: function() {
    util.showToast('生成海报功能开发中')
  },

  onShareAppMessage: function() {
    const userInfo = this.data.userInfo
    
    if (userInfo && userInfo.isDistributor) {
      return {
        title: '加入我的团队，一起赚钱！',
        path: `/pages/index/index?distributorId=${userInfo._id}`,
        imageUrl: '/images/share-distribution.png'
      }
    }
    
    return {
      title: '发现一个好店，快来看看！',
      path: '/pages/index/index'
    }
  },

  onShareTimeline: function() {
    const userInfo = this.data.userInfo
    let query = ''
    
    if (userInfo && userInfo.isDistributor) {
      query = `distributorId=${userInfo._id}`
    }
    
    return {
      title: userInfo && userInfo.isDistributor ? '加入我的团队，一起赚钱！' : '发现一个好店，快来看看！',
      query: query,
      imageUrl: '/images/share-distribution.png'
    }
  }
})
