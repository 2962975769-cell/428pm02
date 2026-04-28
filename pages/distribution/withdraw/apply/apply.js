const app = getApp()
const util = require('../../../../utils/util.js')

Page({
  data: {
    userInfo: null,
    availableCommission: 0,
    withdrawAmount: '',
    bankName: '',
    bankAccount: '',
    accountName: '',
    bankList: [
      '工商银行',
      '农业银行',
      '中国银行',
      '建设银行',
      '交通银行',
      '招商银行',
      '浦发银行',
      '民生银行',
      '兴业银行',
      '中信银行',
      '华夏银行',
      '平安银行',
      '光大银行',
      '邮政储蓄银行',
      '微信零钱',
      '支付宝'
    ],
    showBankPicker: false,
    submitting: false,
    minWithdrawAmount: 100,
    feeRate: 0.006
  },

  onLoad: function(options) {
    this.initPage()
  },

  initPage: function() {
    const userInfo = app.globalData.userInfo
    
    if (!userInfo) {
      util.showToast('请先登录')
      setTimeout(() => {
        util.navigateBack()
      }, 1500)
      return
    }
    
    this.setData({ 
      userInfo,
      availableCommission: userInfo.availableCommission || 0
    })
  },

  onAmountInput: function(e) {
    const value = e.detail.value
    this.setData({ withdrawAmount: value })
  },

  onBankAccountInput: function(e) {
    const value = e.detail.value
    this.setData({ bankAccount: value })
  },

  onAccountNameInput: function(e) {
    const value = e.detail.value
    this.setData({ accountName: value })
  },

  showBankPicker: function() {
    this.setData({ showBankPicker: true })
  },

  hideBankPicker: function() {
    this.setData({ showBankPicker: false })
  },

  onBankSelect: function(e) {
    const index = e.detail.value
    const bankName = this.data.bankList[index]
    this.setData({ 
      bankName,
      showBankPicker: false
    })
  },

  quickInput: function(e) {
    const type = e.currentTarget.dataset.type
    let amount = 0
    
    if (type === 'all') {
      amount = this.data.availableCommission
    } else if (type === 'half') {
      amount = Math.floor(this.data.availableCommission / 2 * 100) / 100
    }
    
    this.setData({ withdrawAmount: amount.toString() })
  },

  getRealAmount: function() {
    const amount = parseFloat(this.data.withdrawAmount) || 0
    const fee = Math.floor(amount * this.data.feeRate * 100) / 100
    return amount - fee
  },

  getFee: function() {
    const amount = parseFloat(this.data.withdrawAmount) || 0
    return Math.floor(amount * this.data.feeRate * 100) / 100
  },

  submitWithdraw: function() {
    if (this.data.submitting) return
    
    const amount = parseFloat(this.data.withdrawAmount)
    
    if (!amount || amount <= 0) {
      util.showToast('请输入提现金额')
      return
    }
    
    if (amount < this.data.minWithdrawAmount) {
      util.showToast(`最低提现${this.data.minWithdrawAmount}元`)
      return
    }
    
    if (amount > this.data.availableCommission) {
      util.showToast('可用佣金不足')
      return
    }
    
    if (!this.data.bankName) {
      util.showToast('请选择提现方式')
      return
    }
    
    if (!this.data.bankAccount) {
      util.showToast('请输入收款账号')
      return
    }
    
    if (!this.data.accountName) {
      util.showToast('请输入收款人姓名')
      return
    }

    this.setData({ submitting: true })
    util.showLoading('提交中...')

    wx.cloud.callFunction({
      name: 'distribution',
      data: {
        action: 'applyWithdraw',
        data: {
          amount: amount,
          bankName: this.data.bankName,
          bankAccount: this.data.bankAccount,
          accountName: this.data.accountName
        }
      }
    }).then(res => {
      util.hideLoading()
      this.setData({ submitting: false })
      
      if (res.result.code === 0) {
        util.showToast('申请成功', 'success')
        setTimeout(() => {
          util.navigateBack()
        }, 1500)
      } else {
        util.showToast(res.result.message || '申请失败')
      }
    }).catch(err => {
      util.hideLoading()
      this.setData({ submitting: false })
      console.error('申请提现失败:', err)
      util.showToast('申请失败')
    })
  }
})
