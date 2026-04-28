const app = getApp()
const util = require('../../../utils/util.js')

Page({
  data: {
    teamList: [],
    stats: {
      totalCount: 0,
      level1Count: 0,
      level2Count: 0,
      todayNew: 0
    },
    currentLevel: 0,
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
      this.getTeamList()
    }
  },

  initPage: function() {
    this.setData({ loading: true })
    
    Promise.all([
      this.getTeamStats(),
      this.getTeamList()
    ]).then(() => {
      this.setData({ loading: false })
    }).catch(err => {
      console.error('初始化团队页面失败:', err)
      this.setData({ loading: false })
    })
  },

  refreshData: function() {
    this.setData({
      page: 1,
      teamList: [],
      hasMore: true
    })
    
    return Promise.all([
      this.getTeamStats(),
      this.getTeamList()
    ])
  },

  getTeamStats: function() {
    return new Promise((resolve, reject) => {
      const userInfo = app.globalData.userInfo
      
      if (!userInfo) {
        resolve()
        return
      }

      const db = wx.cloud.database()
      const _ = db.command
      
      const todayStart = new Date()
      todayStart.setHours(0, 0, 0, 0)

      Promise.all([
        db.collection('teams').where({
          distributorId: userInfo._id
        }).count(),
        db.collection('teams').where({
          distributorId: userInfo._id,
          level: 1
        }).count(),
        db.collection('teams').where({
          distributorId: userInfo._id,
          level: 2
        }).count(),
        db.collection('teams').where({
          distributorId: userInfo._id,
          createTime: _.gte(todayStart)
        }).count()
      ]).then(results => {
        this.setData({
          stats: {
            totalCount: results[0].total,
            level1Count: results[1].total,
            level2Count: results[2].total,
            todayNew: results[3].total
          }
        })
        resolve()
      }).catch(err => {
        console.error('获取团队统计失败:', err)
        resolve()
      })
    })
  },

  getTeamList: function() {
    return new Promise((resolve, reject) => {
      this.setData({ loading: true })

      wx.cloud.callFunction({
        name: 'distribution',
        data: {
          action: 'getTeam',
          data: {
            page: this.data.page,
            pageSize: this.data.pageSize,
            level: this.data.currentLevel || undefined
          }
        }
      }).then(res => {
        if (res.result.code === 0) {
          const data = res.result.data
          const newTeam = data.list.map(item => ({
            ...item,
            levelText: item.level === 1 ? '一级' : item.level === 2 ? '二级' : '其他'
          }))
          
          this.setData({
            teamList: this.data.page === 1 
              ? newTeam 
              : [...this.data.teamList, ...newTeam],
            hasMore: data.hasMore,
            loading: false
          })
          
          resolve()
        } else {
          console.error('获取团队列表失败:', res.result.message)
          this.setData({ loading: false })
          reject(new Error(res.result.message))
        }
      }).catch(err => {
        console.error('获取团队列表失败:', err)
        this.setData({ loading: false })
        reject(err)
      })
    })
  },

  switchLevel: function(e) {
    const level = e.currentTarget.dataset.level
    
    if (level === this.data.currentLevel) return
    
    this.setData({
      currentLevel: level,
      page: 1,
      teamList: [],
      hasMore: true
    })
    
    this.getTeamList()
  },

  goToMemberDetail: function(e) {
    const memberId = e.currentTarget.dataset.id
    util.showToast('查看成员详情功能开发中')
  },

  goToMemberOrders: function(e) {
    const memberId = e.currentTarget.dataset.id
    util.showToast('查看成员订单功能开发中')
  }
})
