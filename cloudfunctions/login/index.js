// 云函数入口文件
const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()

// 云函数入口函数
exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID

  try {
    const userResult = await db.collection('users').where({
      _openid: openid
    }).get()

    if (userResult.data.length > 0) {
      const user = userResult.data[0]
      await db.collection('users').doc(user._id).update({
        data: {
          lastLoginTime: db.serverDate(),
          updateTime: db.serverDate()
        }
      })
      return {
        code: 0,
        message: '登录成功',
        data: user
      }
    } else {
      const newUser = {
        _openid: openid,
        nickName: '微信用户',
        avatarUrl: '',
        phone: '',
        role: 'user',
        balance: 0,
        points: 0,
        distributorId: null,
        parentDistributorId: null,
        isDistributor: false,
        distributorLevel: 0,
        totalCommission: 0,
        availableCommission: 0,
        teamCount: 0,
        createTime: db.serverDate(),
        updateTime: db.serverDate(),
        lastLoginTime: db.serverDate()
      }

      const createResult = await db.collection('users').add({
        data: newUser
      })

      newUser._id = createResult._id
      return {
        code: 0,
        message: '注册成功',
        data: newUser
      }
    }
  } catch (err) {
    console.error('登录失败:', err)
    return {
      code: -1,
      message: '登录失败',
      error: err
    }
  }
}
