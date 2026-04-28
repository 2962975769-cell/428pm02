const app = getApp()
const util = require('../../utils/util.js')

Page({
  data: {
    banners: [],
    categories: [],
    hotGoods: [],
    newGoods: [],
    recommendGoods: [],
    loading: true,
    currentBanner: 0
  },

  onLoad: function(options) {
    this.initPage()
    
    if (options.scene) {
      this.handleScene(options.scene)
    }
    if (options.distributorId) {
      this.bindDistributor(options.distributorId)
    }
  },

  onShow: function() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({
        selected: 0
      })
    }
    
    if (app.globalData.userInfo) {
      this.checkUserRole()
    }
  },

  onPullDownRefresh: function() {
    this.initPage().then(() => {
      wx.stopPullDownRefresh()
    })
  },

  onShareAppMessage: function() {
    const userInfo = app.globalData.userInfo
    const sharePath = '/pages/index/index'
    
    if (userInfo && userInfo.isDistributor) {
      return {
        title: '发现一个好店，快来看看！',
        path: `${sharePath}?distributorId=${userInfo._id}`,
        imageUrl: '/images/share-default.png'
      }
    }
    
    return {
      title: '发现一个好店，快来看看！',
      path: sharePath,
      imageUrl: '/images/share-default.png'
    }
  },

  onShareTimeline: function() {
    const userInfo = app.globalData.userInfo
    const query = userInfo && userInfo.isDistributor 
      ? `distributorId=${userInfo._id}` 
      : ''
    
    return {
      title: '发现一个好店，快来看看！',
      query: query,
      imageUrl: '/images/share-default.png'
    }
  },

  initPage: async function() {
    this.setData({ loading: true })
    
    try {
      await Promise.all([
        this.getBanners(),
        this.getCategories(),
        this.getHotGoods(),
        this.getNewGoods(),
        this.getRecommendGoods()
      ])
    } catch (err) {
      console.error('初始化首页失败:', err)
      util.showToast('加载失败，请重试')
    } finally {
      this.setData({ loading: false })
    }
  },

  getBanners: function() {
    return new Promise((resolve, reject) => {
      const db = wx.cloud.database()
      db.collection('banners')
        .where({ status: 1 })
        .orderBy('sort', 'asc')
        .get()
        .then(res => {
          this.setData({ banners: res.data })
          resolve(res.data)
        })
        .catch(err => {
          console.error('获取轮播图失败:', err)
          this.setData({
            banners: [
              { _id: '1', image: '/images/banner1.jpg', link: '', sort: 1 },
              { _id: '2', image: '/images/banner2.jpg', link: '', sort: 2 }
            ]
          })
          resolve([])
        })
    })
  },

  getCategories: function() {
    return new Promise((resolve, reject) => {
      const db = wx.cloud.database()
      db.collection('categories')
        .where({ status: 1 })
        .orderBy('sort', 'asc')
        .limit(10)
        .get()
        .then(res => {
          this.setData({ categories: res.data })
          resolve(res.data)
        })
        .catch(err => {
          console.error('获取分类失败:', err)
          this.setData({
            categories: [
              { _id: '1', name: '全部', icon: '/images/category/all.png', sort: 1 },
              { _id: '2', name: '服装', icon: '/images/category/clothes.png', sort: 2 },
              { _id: '3', name: '美妆', icon: '/images/category/beauty.png', sort: 3 },
              { _id: '4', name: '食品', icon: '/images/category/food.png', sort: 4 },
              { _id: '5', name: '家居', icon: '/images/category/home.png', sort: 5 },
              { _id: '6', name: '数码', icon: '/images/category/digital.png', sort: 6 },
              { _id: '7', name: '母婴', icon: '/images/category/baby.png', sort: 7 },
              { _id: '8', name: '运动', icon: '/images/category/sports.png', sort: 8 }
            ]
          })
          resolve([])
        })
    })
  },

  getHotGoods: function() {
    return new Promise((resolve, reject) => {
      const db = wx.cloud.database()
      db.collection('goods')
        .where({ 
          status: 1,
          isHot: true
        })
        .orderBy('sales', 'desc')
        .limit(6)
        .get()
        .then(res => {
          this.setData({ hotGoods: res.data })
          resolve(res.data)
        })
        .catch(err => {
          console.error('获取热门商品失败:', err)
          this.setData({
            hotGoods: this.getMockGoods(6)
          })
          resolve([])
        })
    })
  },

  getNewGoods: function() {
    return new Promise((resolve, reject) => {
      const db = wx.cloud.database()
      db.collection('goods')
        .where({ 
          status: 1,
          isNew: true
        })
        .orderBy('createTime', 'desc')
        .limit(6)
        .get()
        .then(res => {
          this.setData({ newGoods: res.data })
          resolve(res.data)
        })
        .catch(err => {
          console.error('获取新品失败:', err)
          this.setData({
            newGoods: this.getMockGoods(6)
          })
          resolve([])
        })
    })
  },

  getRecommendGoods: function() {
    return new Promise((resolve, reject) => {
      const db = wx.cloud.database()
      db.collection('goods')
        .where({ 
          status: 1,
          isRecommend: true
        })
        .orderBy('sort', 'asc')
        .limit(10)
        .get()
        .then(res => {
          this.setData({ recommendGoods: res.data })
          resolve(res.data)
        })
        .catch(err => {
          console.error('获取推荐商品失败:', err)
          this.setData({
            recommendGoods: this.getMockGoods(10)
          })
          resolve([])
        })
    })
  },

  getMockGoods: function(count) {
    const goods = []
    const names = ['时尚连衣裙', '保湿面膜', '进口零食', '智能手环', '纯棉T恤', '护肤套装', '运动鞋', '休闲裤', '香水', '包包']
    for (let i = 0; i < count; i++) {
      goods.push({
        _id: `mock_${i}`,
        name: names[i % names.length],
        price: (Math.random() * 500 + 10).toFixed(2),
        originalPrice: (Math.random() * 800 + 100).toFixed(2),
        image: '/images/goods-default.jpg',
        sales: Math.floor(Math.random() * 1000),
        isHot: true,
        isNew: i < 3
      })
    }
    return goods
  },

  handleScene: function(scene) {
    console.log('处理场景值:', scene)
  },

  bindDistributor: function(distributorId) {
    wx.setStorageSync('referrerDistributorId', distributorId)
    console.log('绑定推荐人:', distributorId)
  },

  checkUserRole: function() {
    const userInfo = app.globalData.userInfo
    if (userInfo && userInfo.role === 'merchant') {
      wx.setTabBarItem({
        index: 3,
        text: '商家中心',
        iconPath: '/images/tabbar/merchant.png',
        selectedIconPath: '/images/tabbar/merchant-active.png'
      })
    }
  },

  bannerChange: function(e) {
    this.setData({
      currentBanner: e.detail.current
    })
  },

  goToSearch: function() {
    util.navigateTo('/pages/goods/list/list')
  },

  goToCategory: function(e) {
    const category = e.currentTarget.dataset.category
    if (category._id === '1') {
      util.navigateTo('/pages/goods/list/list')
    } else {
      util.navigateTo(`/pages/goods/list/list?categoryId=${category._id}`)
    }
  },

  goToGoodsDetail: function(e) {
    const goodsId = e.currentTarget.dataset.id
    util.navigateTo(`/pages/goods/detail/detail?id=${goodsId}`)
  },

  goToMerchant: function() {
    const userInfo = app.globalData.userInfo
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

  goToDistribution: function() {
    const userInfo = app.globalData.userInfo
    if (!userInfo) {
      util.showToast('请先登录')
      return
    }
    
    util.navigateTo('/pages/distribution/index/index')
  }
})
