const app = getApp()
const util = require('../../../utils/util.js')

Page({
  data: {
    withdrawList: [],
    stats: {
      totalWithdraw: 0,
      pendingWithdraw: 0,
      successWithdraw: 0
    },
    currentStatus: '',
    loading: true,
    hasMore: true,
    page: 1,
    pageSize: 20
  },

  onLoad: function(options) {
    this.initPage()
  },

  onShow: function() {
    this.refreshData()
  },

  onPullDownRefresh: function() {
    this.refreshData().then(() => {
      wx.stopPullDownRefresh()
    })
  },

  onReachBottom: function() {
    if (this.data.hasMore && !this.data.loading) {
      this.setData({ page: this.data.page + 1 })
      this.getWithdrawList()
    }
  },

  initPage: function() {
    this.setData({ loading: true })
    
    Promise.all([
      this.getWithdrawStats(),
      this.getWithdrawList()
    ]).then(() => {
      this.setData({ loading: false })
    }).catch(err => {
      console.error('初始化提现页面失败:', err)
      this.setData({ loading: false })
    })
  },

  refreshData: function() {
    this.setData({
      page: 1,
      withdrawList: [],
      hasMore: true
    })
    
    return Promise.all([
      this.getWithdrawStats(),
      this.getWithdrawList()
    ])
  },

  getWithdrawStats: function() {
    return new Promise((resolve, reject) => {
      const userInfo = app.globalData.userInfo
      
      if (!userInfo) {
        resolve()
        return
      }

      const db = wx.cloud.database()
      const _ = db.command
      
      Promise.all([
        db.collection('withdraws').where({
          distributorId: userInfo._id
        }).count(),
        db.collection('withdraws').where({
          distributorId: userInfo._id,
          status: 'pending'
        }).count(),
        db.collection('withdraws').where({
          distributorId: userInfo._id,
          status: 'success'
        }).count()
      ]).then(results => {
        this.setData({
          stats: {
            totalWithdraw: results[0].total,
            pendingWithdraw: results[1].total,
            successWithdraw: results[2].total
          }
        })
        resolve()
      }).catch(err => {
        console.error('获取提现统计失败:', err)
        resolve()
      })
    })
  },

  getWithdrawList: function() {
    return new Promise((resolve, reject) => {
      this.setData({ loading: true })

      wx.cloud.callFunction({
        name: 'distribution',
        data: {
          action: 'getWithdrawList',
          data: {
            page: this.data.page,
            pageSize: this.data.pageSize,
            status: this.data.currentStatus || undefined
          }
        }
      }).then(res => {
        if (res.result.code === 0) {
          const data = res.result.data
          const newWithdraws = data.list.map(item => ({
            ...item,
            statusText: this.getStatusText(item.status),
            statusColor: this.getStatusColor(item.status)
          }))
          
          this.setData({
            withdrawList: this.data.page === 1 
              ? newWithdraws 
              : [...this.data.withdrawList, ...newWithdraws],
            hasMore: data.hasMore,
            loading: false
          })
          
          resolve()
        } else {
          console.error('获取提现列表失败:', res.result.message)
          this.setData({ loading: false })
          reject(new Error(res.result.message))
        }
      }).catch(err => {
        console.error('获取提现列表失败:', err)
        this.setData({ loading: false })
        reject(err)
      })
    })
  },

  getStatusText: function(status) {
    const statusMap = {
      'pending': '审核中',
      'success': '已到账',
      'failed': '已拒绝'
    }
    return statusMap[status] || status
  },

  getStatusColor: function(status) {
    const colorMap = {
      'pending': '#faad14',
      'success': '#52c41a',
      'failed': '#ff4d4f'
    }
    return colorMap[status] || '#666666'
  },

  switchStatus: function(e) {
    const status = e.currentTarget.dataset.status
    
    if (status === this.data.currentStatus) return
    
    this.setData({
      currentStatus: status,
      page: 1,
      withdrawList: [],
      hasMore: true
    })
    
    this.getWithdrawList()
  },

  goToApply: function() {
    const userInfo = app.globalData.userInfo
    if (!userInfo) {
      util.showToast('请先登录')
      return
    }
    
    if (userInfo.availableCommission < 100) {
      util.showToast('最低提现金额为100元')
      return
    }
    
    util.navigateTo('/pages/distribution/withdraw/apply/apply')
  },

  goToDetail: function(e) {
    const withdrawId = e.currentTarget.dataset.id
    util.showToast('查看提现详情功能开发中')
  }
})
