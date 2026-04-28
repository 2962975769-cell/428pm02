const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const _ = db.command

// 云函数入口函数
exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  const { action, data } = event

  switch (action) {
    case 'createOrder':
      return createPaymentOrder(wxContext.OPENID, data)
    case 'balancePay':
      return balancePay(wxContext.OPENID, data)
    case 'notify':
      return paymentNotify(data)
    default:
      return {
        code: -1,
        message: '未知操作'
      }
  }
}

// 创建微信支付订单
async function createPaymentOrder(openid, data) {
  const { orderId, amount, description } = data

  try {
    const orderResult = await db.collection('orders').doc(orderId).get()
    const order = orderResult.data

    if (order._openid !== openid) {
      return {
        code: -1,
        message: '无权操作该订单'
      }
    }

    if (order.status !== 'pending_pay') {
      return {
        code: -1,
        message: '订单状态异常'
      }
    }

    const totalFee = Math.floor(amount * 100)

    if (totalFee < 1) {
      return {
        code: -1,
        message: '支付金额不能小于0.01元'
      }
    }

    const paymentParams = {
      timeStamp: String(Math.floor(Date.now() / 1000)),
      nonceStr: Math.random().toString(36).substr(2, 32),
      package: `prepay_id=wx${Date.now()}`,
      signType: 'RSA',
      paySign: 'mock_pay_signature'
    }

    return {
      code: 0,
      message: '创建支付订单成功',
      data: paymentParams
    }

  } catch (err) {
    console.error('创建支付订单失败:', err)
    return {
      code: -1,
      message: '创建支付订单失败',
      error: err.message
    }
  }
}

// 余额支付
async function balancePay(openid, data) {
  const { orderId } = data

  try {
    const orderResult = await db.collection('orders').doc(orderId).get()
    const order = orderResult.data

    if (order._openid !== openid) {
      return {
        code: -1,
        message: '无权操作该订单'
      }
    }

    if (order.status !== 'pending_pay') {
      return {
        code: -1,
        message: '订单状态异常'
      }
    }

    const userResult = await db.collection('users').where({
      _openid: openid
    }).get()

    if (userResult.data.length === 0) {
      return {
        code: -1,
        message: '用户不存在'
      }
    }

    const user = userResult.data[0]
    const userId = user._id

    if (user.balance < order.payAmount) {
      return {
        code: -1,
        message: '余额不足'
      }
    }

    await db.collection('users').doc(userId).update({
      data: {
        balance: _.inc(-order.payAmount),
        updateTime: db.serverDate()
      }
    })

    await db.collection('orders').doc(orderId).update({
      data: {
        status: 'pending_ship',
        payStatus: 'paid',
        paymentMethod: 'balance',
        payTime: db.serverDate(),
        updateTime: db.serverDate()
      }
    })

    if (order.distributorId && order.commissionAmount > 0) {
      await createCommissionRecords(order)
    }

    if (order.pointsEarned > 0) {
      await addPoints(userId, order.pointsEarned, '订单消费赠送', orderId)
    }

    const itemsResult = await db.collection('order_items')
      .where({ orderId })
      .get()

    for (const item of itemsResult.data) {
      await db.collection('goods').doc(item.goodsId).update({
        data: {
          sales: _.inc(item.quantity),
          stock: _.inc(-item.quantity)
        }
      })
    }

    return {
      code: 0,
      message: '支付成功'
    }

  } catch (err) {
    console.error('余额支付失败:', err)
    return {
      code: -1,
      message: '支付失败',
      error: err.message
    }
  }
}

// 支付回调通知
async function paymentNotify(data) {
  const { orderNo, transactionId, payTime } = data

  try {
    const orderResult = await db.collection('orders').where({
      orderNo
    }).get()

    if (orderResult.data.length === 0) {
      return {
        code: -1,
        message: '订单不存在'
      }
    }

    const order = orderResult.data[0]
    const orderId = order._id

    if (order.payStatus === 'paid') {
      return {
        code: 0,
        message: '订单已支付'
      }
    }

    await db.collection('orders').doc(orderId).update({
      data: {
        status: 'pending_ship',
        payStatus: 'paid',
        paymentMethod: 'wechat',
        transactionId,
        payTime: payTime || db.serverDate(),
        updateTime: db.serverDate()
      }
    })

    if (order.distributorId && order.commissionAmount > 0) {
      await createCommissionRecords(order)
    }

    if (order.pointsEarned > 0) {
      await addPoints(order.userId, order.pointsEarned, '订单消费赠送', orderId)
    }

    const itemsResult = await db.collection('order_items')
      .where({ orderId })
      .get()

    for (const item of itemsResult.data) {
      await db.collection('goods').doc(item.goodsId).update({
        data: {
          sales: _.inc(item.quantity),
          stock: _.inc(-item.quantity)
        }
      })
    }

    return {
      code: 0,
      message: '支付回调处理成功'
    }

  } catch (err) {
    console.error('支付回调处理失败:', err)
    return {
      code: -1,
      message: '支付回调处理失败',
      error: err.message
    }
  }
}

// 创建佣金记录
async function createCommissionRecords(order) {
  try {
    const itemsResult = await db.collection('order_items')
      .where({ orderId: order._id })
      .get()

    const distributorResult = await db.collection('users').doc(order.distributorId).get()
    const distributor = distributorResult.data

    for (const item of itemsResult.data) {
      let commissionAmount = 0
      
      if (item.commissionAmount > 0) {
        commissionAmount = item.commissionAmount
      } else if (item.commissionRate > 0) {
        commissionAmount = item.totalAmount * item.commissionRate / 100
      }

      if (commissionAmount > 0) {
        await db.collection('commissions').add({
          data: {
            distributorId: order.distributorId,
            orderId: order._id,
            orderNo: order.orderNo,
            orderItemId: item._id,
            goodsId: item.goodsId,
            goodsName: item.goodsName,
            level: 1,
            amount: commissionAmount,
            rate: item.commissionRate || 0,
            status: 'pending',
            createTime: db.serverDate()
          }
        })

        await db.collection('users').doc(order.distributorId).update({
          data: {
            totalCommission: _.inc(commissionAmount),
            updateTime: db.serverDate()
          }
        })
      }
    }

    if (distributor.parentDistributorId) {
      for (const item of itemsResult.data) {
        const parentCommissionRate = 3
        const parentCommissionAmount = item.totalAmount * parentCommissionRate / 100

        if (parentCommissionAmount > 0) {
          await db.collection('commissions').add({
            data: {
              distributorId: distributor.parentDistributorId,
              orderId: order._id,
              orderNo: order.orderNo,
              orderItemId: item._id,
              goodsId: item.goodsId,
              goodsName: item.goodsName,
              level: 2,
              amount: parentCommissionAmount,
              rate: parentCommissionRate,
              status: 'pending',
              createTime: db.serverDate()
            }
          })

          await db.collection('users').doc(distributor.parentDistributorId).update({
            data: {
              totalCommission: _.inc(parentCommissionAmount),
              updateTime: db.serverDate()
            }
          })
        }
      }
    }
  } catch (err) {
    console.error('创建佣金记录失败:', err)
  }
}

// 添加积分
async function addPoints(userId, amount, description, orderId) {
  try {
    const userResult = await db.collection('users').doc(userId).get()
    const user = userResult.data
    const newBalance = (user.points || 0) + amount

    await db.collection('users').doc(userId).update({
      data: {
        points: newBalance,
        updateTime: db.serverDate()
      }
    })

    await db.collection('points_records').add({
      data: {
        userId,
        type: 'income',
        amount,
        balance: newBalance,
        description,
        orderId: orderId || '',
        createTime: db.serverDate()
      }
    })
  } catch (err) {
    console.error('添加积分失败:', err)
  }
}
