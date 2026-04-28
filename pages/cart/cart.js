const app = getApp()
const util = require('../../utils/util.js')

Page({
  data: {
    cartList: [],
    selectedAll: true,
    totalAmount: 0,
    selectedCount: 0,
    loading: true,
    isEditMode: false
  },

  onLoad: function(options) {
    this.loadCart()
  },

  onShow: function() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({
        selected: 2
      })
    }
    
    this.loadCart()
  },

  onPullDownRefresh: function() {
    this.loadCart().then(() => {
      wx.stopPullDownRefresh()
    })
  },

  loadCart: function() {
    this.setData({ loading: true })
    
    return new Promise((resolve, reject) => {
      const userInfo = app.globalData.userInfo
      
      if (userInfo) {
        const db = wx.cloud.database()
        db.collection('carts')
          .where({ userId: userInfo._id })
          .get()
          .then(res => {
            const cartList = res.data.map(item => ({
              ...item,
              selected: item.selected !== false
            }))
            this.setData({ 
              cartList,
              loading: false
            })
            this.calculateTotal()
            resolve(cartList)
          })
          .catch(err => {
            console.error('获取购物车失败:', err)
            this.loadLocalCart()
            reject(err)
          })
      } else {
        this.loadLocalCart()
        resolve([])
      }
    })
  },

  loadLocalCart: function() {
    const cart = wx.getStorageSync('cart') || []
    this.setData({ 
      cartList: cart,
      loading: false
    })
    this.calculateTotal()
  },

  calculateTotal: function() {
    const cartList = this.data.cartList
    let totalAmount = 0
    let selectedCount = 0
    let selectedAll = cartList.length > 0

    cartList.forEach(item => {
      if (item.selected) {
        totalAmount += item.price * item.quantity
        selectedCount += item.quantity
      } else {
        selectedAll = false
      }
    })

    this.setData({
      totalAmount,
      selectedCount,
      selectedAll
    })
  },

  toggleSelectAll: function() {
    const selectedAll = !this.data.selectedAll
    const cartList = this.data.cartList.map(item => ({
      ...item,
      selected: selectedAll
    }))

    this.setData({ cartList, selectedAll })
    this.calculateTotal()
    this.saveCart(cartList)
  },

  toggleSelect: function(e) {
    const index = e.currentTarget.dataset.index
    const cartList = this.data.cartList
    cartList[index].selected = !cartList[index].selected

    let selectedAll = cartList.every(item => item.selected)

    this.setData({ cartList, selectedAll })
    this.calculateTotal()
    this.saveCart(cartList)
  },

  quantityChange: function(e) {
    const index = e.currentTarget.dataset.index
    const type = e.currentTarget.dataset.type
    const cartList = this.data.cartList
    let quantity = cartList[index].quantity

    if (type === 'minus') {
      if (quantity > 1) {
        quantity--
      } else {
        this.removeItem(index)
        return
      }
    } else if (type === 'plus') {
      const stock = cartList[index].stock || 999
      if (quantity < stock) {
        quantity++
      } else {
        util.showToast('库存不足')
        return
      }
    }

    cartList[index].quantity = quantity
    this.setData({ cartList })
    this.calculateTotal()
    this.saveCart(cartList)
  },

  removeItem: function(index) {
    const cartList = this.data.cartList
    cartList.splice(index, 1)
    this.setData({ cartList })
    this.calculateTotal()
    this.saveCart(cartList)
  },

  deleteSelected: function() {
    const cartList = this.data.cartList.filter(item => !item.selected)
    this.setData({ cartList, selectedAll: false })
    this.calculateTotal()
    this.saveCart(cartList)
  },

  saveCart: function(cartList) {
    const userInfo = app.globalData.userInfo
    
    if (userInfo) {
      cartList.forEach(item => {
        if (item._id) {
          const db = wx.cloud.database()
          db.collection('carts').doc(item._id).update({
            data: {
              quantity: item.quantity,
              selected: item.selected,
              updateTime: db.serverDate()
            }
          }).catch(err => {
            console.error('更新购物车失败:', err)
          })
        }
      })
    }
    
    wx.setStorageSync('cart', cartList)
    app.updateCartCount()
  },

  toggleEditMode: function() {
    this.setData({ isEditMode: !this.data.isEditMode })
  },

  goToCheckout: function() {
    const selectedItems = this.data.cartList.filter(item => item.selected)
    
    if (selectedItems.length === 0) {
      util.showToast('请选择要结算的商品')
      return
    }
    
    const userInfo = app.globalData.userInfo
    if (!userInfo) {
      util.showToast('请先登录')
      return
    }
    
    wx.setStorageSync('orderGoods', selectedItems)
    util.navigateTo('/pages/order/confirm/confirm')
  },

  goToGoodsDetail: function(e) {
    const goodsId = e.currentTarget.dataset.id
    util.navigateTo(`/pages/goods/detail/detail?id=${goodsId}`)
  },

  goToLogin: function() {
    util.navigateTo('/pages/login/login')
  }
})
