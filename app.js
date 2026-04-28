App({
  globalData: {
    userInfo: null,
    cartCount: 0,
    isMerchant: false,
    distributorId: null
  },

  onLaunch: function () {
    if (!wx.cloud) {
      console.error('请使用 2.2.3 或以上的基础库以使用云能力')
    } else {
      wx.cloud.init({
        env: 'your-cloud-env-id',
        traceUser: true,
      })
    }

    this.checkLoginStatus()
    this.updateCartCount()
  },

  checkLoginStatus: function() {
    const userInfo = wx.getStorageSync('userInfo')
    if (userInfo) {
      this.globalData.userInfo = userInfo
      this.checkUserRole(userInfo._id)
    }
  },

  checkUserRole: function(userId) {
    const db = wx.cloud.database()
    db.collection('users').doc(userId).get().then(res => {
      this.globalData.isMerchant = res.data.role === 'merchant'
      this.globalData.distributorId = res.data.distributorId || null
    }).catch(err => {
      console.error('获取用户角色失败:', err)
    })
  },

  updateCartCount: function() {
    const cart = wx.getStorageSync('cart') || []
    let count = 0
    cart.forEach(item => {
      count += item.quantity
    })
    this.globalData.cartCount = count
    
    if (typeof this.cartCountCallback === 'function') {
      this.cartCountCallback(count)
    }
  },

  addToCart: function(goods, quantity = 1) {
    let cart = wx.getStorageSync('cart') || []
    const index = cart.findIndex(item => item._id === goods._id)
    
    if (index > -1) {
      cart[index].quantity += quantity
    } else {
      cart.push({
        ...goods,
        quantity: quantity,
        selected: true
      })
    }
    
    wx.setStorageSync('cart', cart)
    this.updateCartCount()
    
    return cart
  },

  removeFromCart: function(goodsId) {
    let cart = wx.getStorageSync('cart') || []
    cart = cart.filter(item => item._id !== goodsId)
    
    wx.setStorageSync('cart', cart)
    this.updateCartCount()
    
    return cart
  },

  updateCartItemQuantity: function(goodsId, quantity) {
    let cart = wx.getStorageSync('cart') || []
    const index = cart.findIndex(item => item._id === goodsId)
    
    if (index > -1) {
      if (quantity <= 0) {
        cart.splice(index, 1)
      } else {
        cart[index].quantity = quantity
      }
    }
    
    wx.setStorageSync('cart', cart)
    this.updateCartCount()
    
    return cart
  },

  clearCart: function() {
    wx.removeStorageSync('cart')
    this.updateCartCount()
  },

  login: function() {
    return new Promise((resolve, reject) => {
      wx.cloud.callFunction({
        name: 'login',
        data: {}
      }).then(res => {
        const userInfo = res.result
        wx.setStorageSync('userInfo', userInfo)
        this.globalData.userInfo = userInfo
        this.checkUserRole(userInfo._id)
        resolve(userInfo)
      }).catch(err => {
        console.error('登录失败:', err)
        reject(err)
      })
    })
  },

  logout: function() {
    wx.removeStorageSync('userInfo')
    this.globalData.userInfo = null
    this.globalData.isMerchant = false
    this.globalData.distributorId = null
  }
})
