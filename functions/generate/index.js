const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

// IP 限流存储（使用云数据库）
const db = cloud.database()

const DAILY_LIMIT = 10

async function getClientIp(event) {
  // 云函数中获取 IP
  return event.userInfo?.openId || 'unknown'
}

async function checkRateLimit(ip) {
  const today = new Date().toDateString()
  
  try {
    const { data } = await db.collection('rate_limits')
      .where({ ip, date: today })
      .get()
    
    if (data.length === 0) {
      await db.collection('rate_limits').add({
        data: { ip, date: today, count: 1 }
      })
      return { allowed: true, remaining: DAILY_LIMIT - 1 }
    }
    
    const record = data[0]
    if (record.count >= DAILY_LIMIT) {
      return { allowed: false, remaining: 0 }
    }
    
    await db.collection('rate_limits').doc(record._id).update({
      data: { count: db.command.inc(1) }
    })
    
    return { allowed: true, remaining: DAILY_LIMIT - record.count - 1 }
  } catch (err) {
    console.error('限流检查失败:', err)
    return { allowed: true, remaining: DAILY_LIMIT }
  }
}

exports.main = async (event, context) => {
  try {
    const ip = await getClientIp(event)
    const { allowed, remaining } = await checkRateLimit(ip)
    
    if (!allowed) {
      return {
        statusCode: 429,
        body: JSON.stringify({
          error: '今日调用次数已达上限（10次），请明天再试',
          remaining: 0
        })
      }
    }
    
    const { topic, style } = event
    
    if (!topic) {
      return {
        statusCode: 400,
        body: JSON.stringify({ error: '请输入主题' })
      }
    }

    const styleMap = {
      curiosity: '制造悬念和好奇心',
      pain: '直击痛点',
      number: '使用数字',
      emotion: '情感共鸣',
      contrast: '对比反差',
    }

    const styleDesc = styleMap[style] || '制造悬念和好奇心'

    const response = await fetch(process.env.DASHSCOPE_BASE_URL + '/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.DASHSCOPE_API_KEY}`,
      },
      body: JSON.stringify({
        model: 'qwen3.6-plus',
        messages: [
          {
            role: 'system',
            content: '你是小红书爆款标题专家，擅长创作吸引点击的标题。',
          },
          {
            role: 'user',
            content: `为"${topic}"创作10个小红书爆款标题。
要求：
- 每个标题15-25字
- 使用${styleDesc}的技巧
- 口语化，有吸引力
- 避免使用"最"、"绝对"等限流词

直接返回JSON数组格式，每个元素是一个标题字符串：
["标题1", "标题2", ...]`,
          },
        ],
        temperature: 0.8,
      }),
    })

    if (!response.ok) {
      throw new Error('API 调用失败')
    }

    const data = await response.json()
    const content = data.choices[0]?.message?.content || '[]'
    
    const jsonMatch = content.match(/\[[\s\S]*\]/)
    if (!jsonMatch) {
      throw new Error('无法解析返回内容')
    }

    const titles = JSON.parse(jsonMatch[0])

    return {
      statusCode: 200,
      body: JSON.stringify({ 
        titles,
        remaining
      })
    }
  } catch (error) {
    console.error('生成失败:', error)
    return {
      statusCode: 500,
      body: JSON.stringify({ error: '生成失败，请稍后重试' })
    }
  }
}
