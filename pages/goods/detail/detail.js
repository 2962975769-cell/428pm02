const app = getApp()
const util = require('../../../utils/util.js')

Page({
  data: {
    goodsId: '',
    goods: null,
    currentImageIndex: 0,
    quantity: 1,
    selectedSpec: {},
    showSpecSelector: false,
    showCart: false,
    cartCount: 0,
    loading: true
  },

  onLoad: function(options) {
    if (options.id) {
      this.setData({ goodsId: options.id })
    }
    
    if (options.distributorId) {
      wx.setStorageSync('referrerDistributorId', options.distributorId)
    }
    
    this.initPage()
  },

  onShow: function() {
    this.updateCartCount()
  },

  onShareAppMessage: function() {
    const goods = this.data.goods
    const userInfo = app.globalData.userInfo
    const sharePath = `/pages/goods/detail/detail?id=${this.data.goodsId}`
    
    if (userInfo && userInfo.isDistributor) {
      return {
        title: goods ? goods.name : '发现一个好商品',
        path: `${sharePath}&distributorId=${userInfo._id}`,
        imageUrl: goods ? goods.images[0] : '/images/share-default.png'
      }
    }
    
    return {
      title: goods ? goods.name : '发现一个好商品',
      path: sharePath,
      imageUrl: goods ? goods.images[0] : '/images/share-default.png'
    }
  },

  onShareTimeline: function() {
    const goods = this.data.goods
    const userInfo = app.globalData.userInfo
    let query = `id=${this.data.goodsId}`
    
    if (userInfo && userInfo.isDistributor) {
      query += `&distributorId=${userInfo._id}`
    }
    
    return {
      title: goods ? goods.name : '发现一个好商品',
      query: query,
      imageUrl: goods ? goods.images[0] : '/images/share-default.png'
    }
  },

  initPage: async function() {
    try {
      await this.getGoodsDetail()
    } catch (err) {
      console.error('初始化商品详情失败:', err)
      util.showToast('加载失败，请重试')
    }
  },

  getGoodsDetail: function() {
    this.setData({ loading: true })
    
    return new Promise((resolve, reject) => {
      const db = wx.cloud.database()
      db.collection('goods')
        .doc(this.data.goodsId)
        .get()
        .then(res => {
          const goods = res.data
          const selectedSpec = {}
          
          if (goods.specs && goods.specs.length > 0) {
            goods.specs.forEach(spec => {
              if (spec.values && spec.values.length > 0) {
                selectedSpec[spec.name] = spec.values[0]
              }
            })
          }
          
          this.setData({
            goods,
            selectedSpec,
            loading: false
          })
          
          resolve(goods)
        })
        .catch(err => {
          console.error('获取商品详情失败:', err)
          const mockGoods = this.getMockGoods()
          this.setData({
            goods: mockGoods,
            loading: false
          })
          reject(err)
        })
    })
  },

  getMockGoods: function() {
    return {
      _id: 'mock_goods_1',
      name: '时尚简约连衣裙 2024夏季新款 显瘦气质中长款',
      price: 199.00,
      originalPrice: 399.00,
      stock: 100,
      sales: 568,
      images: [
        '/images/goods-detail-1.jpg',
        '/images/goods-detail-2.jpg',
        '/images/goods-detail-3.jpg'
      ],
      image: '/images/goods-detail-1.jpg',
      description: '这是一款时尚简约的连衣裙，采用优质面料，舒适透气，显瘦设计，展现女性优雅气质。适合各种场合穿着。',
      specs: [
        {
          name: '颜色',
          values: ['黑色', '白色', '红色']
        },
        {
          name: '尺码',
          values: ['S', 'M', 'L', 'XL']
        }
      ],
      isHot: true,
      isNew: true,
      isRecommend: true,
      commissionRate: 10,
      createTime: new Date()
    }
  },

  updateCartCount: function() {
    const cart = wx.getStorageSync('cart') || []
    let count = 0
    cart.forEach(item => {
      count += item.quantity
    })
    this.setData({ cartCount: count })
  },

  imageChange: function(e) {
    this.setData({
      currentImageIndex: e.detail.current
    })
  },

  previewImage: function(e) {
    const index = e.currentTarget.dataset.index
    const images = this.data.goods.images || []
    wx.previewImage({
      current: images[index],
      urls: images
    })
  },

  selectSpec: function(e) {
    const specName = e.currentTarget.dataset.spec
    const specValue = e.currentTarget.dataset.value
    
    const selectedSpec = { ...this.data.selectedSpec }
    selectedSpec[specName] = specValue
    
    this.setData({ selectedSpec })
  },

  quantityChange: function(e) {
    const type = e.currentTarget.dataset.type
    let quantity = this.data.quantity
    
    if (type === 'minus') {
      if (quantity > 1) {
        quantity--
      }
    } else if (type === 'plus') {
      const stock = this.data.goods ? this.data.goods.stock : 999
      if (quantity < stock) {
        quantity++
      } else {
        util.showToast('库存不足')
      }
    }
    
    this.setData({ quantity })
  },

  quantityInput: function(e) {
    const value = parseInt(e.detail.value) || 1
    const stock = this.data.goods ? this.data.goods.stock : 999
    
    let quantity = value
    if (quantity < 1) quantity = 1
    if (quantity > stock) {
      quantity = stock
      util.showToast('库存不足')
    }
    
    this.setData({ quantity })
  },

  openSpecSelector: function(e) {
    const type = e.currentTarget.dataset.type
    this.setData({
      showSpecSelector: true,
      specActionType: type
    })
  },

  closeSpecSelector: function() {
    this.setData({ showSpecSelector: false })
  },

  addToCart: function() {
    const goods = this.data.goods
    if (!goods) return
    
    const cartItem = {
      ...goods,
      quantity: this.data.quantity,
      selectedSpec: this.data.selectedSpec,
      selected: true
    }
    
    app.addToCart(cartItem, this.data.quantity)
    util.showToast('已加入购物车', 'success')
    this.closeSpecSelector()
    this.updateCartCount()
  },

  buyNow: function() {
    const goods = this.data.goods
    if (!goods) return
    
    const orderGoods = [{
      ...goods,
      quantity: this.data.quantity,
      selectedSpec: this.data.selectedSpec
    }]
    
    wx.setStorageSync('orderGoods', orderGoods)
    this.closeSpecSelector()
    util.navigateTo('/pages/order/confirm/confirm')
  },

  goToCart: function() {
    util.switchTab('/pages/cart/cart')
  },

  goToHome: function() {
    util.switchTab('/pages/index/index')
  },

  collectGoods: function() {
    const userInfo = app.globalData.userInfo
    if (!userInfo) {
      util.showToast('请先登录')
      return
    }
    
    const db = wx.cloud.database()
    db.collection('favorites').add({
      data: {
        userId: userInfo._id,
        goodsId: this.data.goodsId,
        goods: this.data.goods,
        createTime: db.serverDate()
      }
    }).then(res => {
      util.showToast('收藏成功', 'success')
    }).catch(err => {
      console.error('收藏失败:', err)
      util.showToast('收藏失败')
    })
  },

  contactService: function() {
    util.showToast('联系客服功能开发中')
  },

  shareGoods: function() {
    util.showToast('点击右上角分享按钮分享')
  }
})
