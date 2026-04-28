const app = getApp()
const util = require('../../../utils/util.js')

Page({
  data: {
    categoryId: '',
    keyword: '',
    sortType: 'default',
    sortOrder: 'desc',
    categories: [],
    goodsList: [],
    loading: true,
    hasMore: true,
    page: 1,
    pageSize: 20
  },

  onLoad: function(options) {
    if (options.categoryId) {
      this.setData({ categoryId: options.categoryId })
    }
    if (options.keyword) {
      this.setData({ keyword: options.keyword })
    }
    
    this.initPage()
  },

  onPullDownRefresh: function() {
    this.setData({
      page: 1,
      goodsList: [],
      hasMore: true
    })
    this.getGoodsList().then(() => {
      wx.stopPullDownRefresh()
    })
  },

  onReachBottom: function() {
    if (this.data.hasMore && !this.data.loading) {
      this.setData({ page: this.data.page + 1 })
      this.getGoodsList()
    }
  },

  initPage: async function() {
    try {
      await Promise.all([
        this.getCategories(),
        this.getGoodsList()
      ])
    } catch (err) {
      console.error('初始化商品列表失败:', err)
      util.showToast('加载失败，请重试')
    }
  },

  getCategories: function() {
    return new Promise((resolve, reject) => {
      const db = wx.cloud.database()
      db.collection('categories')
        .where({ status: 1 })
        .orderBy('sort', 'asc')
        .get()
        .then(res => {
          const categories = [{ _id: '', name: '全部', icon: '' }, ...res.data]
          this.setData({ categories })
          resolve(res.data)
        })
        .catch(err => {
          console.error('获取分类失败:', err)
          const mockCategories = [
            { _id: '', name: '全部', icon: '' },
            { _id: '1', name: '服装', icon: '' },
            { _id: '2', name: '美妆', icon: '' },
            { _id: '3', name: '食品', icon: '' }
          ]
          this.setData({ categories: mockCategories })
          resolve([])
        })
    })
  },

  getGoodsList: function() {
    this.setData({ loading: true })
    
    return new Promise((resolve, reject) => {
      const db = wx.cloud.database()
      const _ = db.command
      
      let query = db.collection('goods').where({ status: 1 })
      
      if (this.data.categoryId) {
        query = query.where({ categoryId: this.data.categoryId })
      }
      
      if (this.data.keyword) {
        query = query.where({
          name: db.RegExp({
            regexp: this.data.keyword,
            options: 'i'
          })
        })
      }
      
      let orderField = 'createTime'
      let orderOrder = 'desc'
      
      switch (this.data.sortType) {
        case 'price':
          orderField = 'price'
          orderOrder = this.data.sortOrder
          break
        case 'sales':
          orderField = 'sales'
          orderOrder = 'desc'
          break
        case 'new':
          orderField = 'createTime'
          orderOrder = 'desc'
          break
      }
      
      query = query.orderBy(orderField, orderOrder)
      
      const skip = (this.data.page - 1) * this.data.pageSize
      query = query.skip(skip).limit(this.data.pageSize)
      
      query.get()
        .then(res => {
          const newGoods = res.data
          const hasMore = newGoods.length === this.data.pageSize
          
          this.setData({
            goodsList: this.data.page === 1 ? newGoods : [...this.data.goodsList, ...newGoods],
            loading: false,
            hasMore
          })
          
          resolve(res.data)
        })
        .catch(err => {
          console.error('获取商品列表失败:', err)
          const mockGoods = this.getMockGoods()
          this.setData({
            goodsList: this.data.page === 1 ? mockGoods : [...this.data.goodsList, ...mockGoods],
            loading: false,
            hasMore: false
          })
          reject(err)
        })
    })
  },

  getMockGoods: function() {
    const goods = []
    const names = ['时尚连衣裙', '保湿面膜', '进口零食', '智能手环', '纯棉T恤', '护肤套装', '运动鞋', '休闲裤', '香水', '包包', '耳机', '手表', '眼镜', '帽子', '围巾']
    for (let i = 0; i < 10; i++) {
      goods.push({
        _id: `mock_${i}_${Date.now()}`,
        name: names[i % names.length],
        price: (Math.random() * 500 + 10).toFixed(2),
        originalPrice: (Math.random() * 800 + 100).toFixed(2),
        image: '/images/goods-default.jpg',
        sales: Math.floor(Math.random() * 1000),
        stock: Math.floor(Math.random() * 100) + 1,
        isHot: Math.random() > 0.5,
        isNew: Math.random() > 0.7
      })
    }
    return goods
  },

  onSearchInput: util.debounce(function(e) {
    const keyword = e.detail.value
    this.setData({
      keyword,
      page: 1,
      goodsList: [],
      hasMore: true
    })
    this.getGoodsList()
  }, 500),

  onSearch: function() {
    this.setData({
      page: 1,
      goodsList: [],
      hasMore: true
    })
    this.getGoodsList()
  },

  onCategoryChange: function(e) {
    const categoryId = e.currentTarget.dataset.id
    if (categoryId === this.data.categoryId) return
    
    this.setData({
      categoryId,
      page: 1,
      goodsList: [],
      hasMore: true
    })
    this.getGoodsList()
  },

  onSortChange: function(e) {
    const sortType = e.currentTarget.dataset.type
    
    let sortOrder = 'desc'
    if (sortType === 'price' && this.data.sortType === 'price') {
      sortOrder = this.data.sortOrder === 'desc' ? 'asc' : 'desc'
    }
    
    this.setData({
      sortType,
      sortOrder,
      page: 1,
      goodsList: [],
      hasMore: true
    })
    this.getGoodsList()
  },

  goToGoodsDetail: function(e) {
    const goodsId = e.currentTarget.dataset.id
    util.navigateTo(`/pages/goods/detail/detail?id=${goodsId}`)
  },

  addToCart: function(e) {
    const goods = e.currentTarget.dataset.goods
    const cart = app.addToCart(goods, 1)
    util.showToast('已加入购物车', 'success')
  }
})
