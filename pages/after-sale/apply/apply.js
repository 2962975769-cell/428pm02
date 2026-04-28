const app = getApp()
const util = require('../../../utils/util.js')

Page({
  data: {
    orderId: '',
    order: null,
    goodsList: [],
    selectedGoods: [],
    afterSaleType: 'refund',
    reason: '',
    description: '',
    images: [],
    amount: '',
    submitting: false,
    typeOptions: [
      { key: 'refund', name: '仅退款', desc: '未收到货或商品问题，无需退货' },
      { key: 'return_refund', name: '退货退款', desc: '需退回商品后退款' },
      { key: 'exchange', name: '换货', desc: '申请更换商品' }
    ],
    reasonOptions: [
      '不想要了',
      '商品质量问题',
      '商品与描述不符',
      '发错货/漏发',
      '商品损坏',
      '其他原因'
    ]
  },

  onLoad: function(options) {
    if (options.orderId) {
      this.setData({ orderId: options.orderId })
    }
    this.initPage()
  },

  initPage: function() {
    this.getOrderDetail()
  },

  getOrderDetail: function() {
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
        const goodsList = order.items || []
        const selectedGoods = goodsList.map(item => ({
          ...item,
          selected: false
        }))
        
        this.setData({ 
          order,
          goodsList,
          selectedGoods
        })
      } else {
        util.showToast(res.result.message || '获取订单失败')
      }
    }).catch(err => {
      console.error('获取订单详情失败:', err)
      util.showToast('获取订单失败')
    })
  },

  toggleGoodsSelect: function(e) {
    const index = e.currentTarget.dataset.index
    const selectedGoods = this.data.selectedGoods
    selectedGoods[index].selected = !selectedGoods[index].selected
    
    this.setData({ selectedGoods })
  },

  selectType: function(e) {
    const type = e.currentTarget.dataset.type
    this.setData({ afterSaleType: type })
  },

  selectReason: function(e) {
    const index = e.detail.value
    const reason = this.data.reasonOptions[index]
    this.setData({ reason })
  },

  onDescriptionInput: function(e) {
    this.setData({ description: e.detail.value })
  },

  onAmountInput: function(e) {
    this.setData({ amount: e.detail.value })
  },

  chooseImage: function() {
    const maxCount = 9 - this.data.images.length
    if (maxCount <= 0) {
      util.showToast('最多只能上传9张图片')
      return
    }

    wx.chooseImage({
      count: maxCount,
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        const tempFilePaths = res.tempFilePaths
        this.uploadImages(tempFilePaths)
      }
    })
  },

  uploadImages: function(tempFilePaths) {
    util.showLoading('上传中...')
    const uploadedImages = []
    const total = tempFilePaths.length
    let uploaded = 0

    tempFilePaths.forEach((filePath, index) => {
      const cloudPath = `after-sale/${Date.now()}_${index}.jpg`
      
      wx.cloud.uploadFile({
        cloudPath: cloudPath,
        filePath: filePath,
        success: (res) => {
          uploaded++
          uploadedImages.push(res.fileID)
          
          if (uploaded === total) {
            util.hideLoading()
            this.setData({
              images: [...this.data.images, ...uploadedImages]
            })
          }
        },
        fail: (err) => {
          uploaded++
          console.error('上传图片失败:', err)
          
          if (uploaded === total) {
            util.hideLoading()
            if (uploadedImages.length > 0) {
              this.setData({
                images: [...this.data.images, ...uploadedImages]
              })
            }
            util.showToast('部分图片上传失败')
          }
        }
      })
    })
  },

  previewImage: function(e) {
    const index = e.currentTarget.dataset.index
    wx.previewImage({
      current: this.data.images[index],
      urls: this.data.images
    })
  },

  deleteImage: function(e) {
    const index = e.currentTarget.dataset.index
    const images = this.data.images
    images.splice(index, 1)
    this.setData({ images })
  },

  submitAfterSale: function() {
    if (this.data.submitting) return

    const selectedGoods = this.data.selectedGoods.filter(item => item.selected)
    if (selectedGoods.length === 0) {
      util.showToast('请选择要售后的商品')
      return
    }

    if (!this.data.reason) {
      util.showToast('请选择售后原因')
      return
    }

    if (this.data.afterSaleType !== 'exchange' && !this.data.amount) {
      util.showToast('请输入退款金额')
      return
    }

    this.setData({ submitting: true })
    util.showLoading('提交中...')

    const db = wx.cloud.database()
    const userInfo = app.globalData.userInfo

    const afterSaleData = {
      orderId: this.data.orderId,
      orderNo: this.data.order.orderNo,
      userId: userInfo._id,
      _openid: userInfo._openid,
      type: this.data.afterSaleType,
      reason: this.data.reason,
      description: this.data.description,
      images: this.data.images,
      amount: parseFloat(this.data.amount) || 0,
      goods: selectedGoods.map(item => ({
        orderItemId: item._id,
        goodsId: item.goodsId,
        goodsName: item.goodsName,
        goodsImage: item.goodsImage,
        specs: item.specs,
        price: item.price,
        quantity: item.quantity
      })),
      status: 'pending',
      createTime: db.serverDate(),
      updateTime: db.serverDate()
    }

    db.collection('after_sales').add({
      data: afterSaleData
    }).then(res => {
      util.hideLoading()
      this.setData({ submitting: false })
      
      util.showToast('提交成功', 'success')
      setTimeout(() => {
        util.navigateBack()
      }, 1500)
    }).catch(err => {
      util.hideLoading()
      this.setData({ submitting: false })
      console.error('提交售后失败:', err)
      util.showToast('提交失败')
    })
  }
})
