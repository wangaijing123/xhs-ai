import { NextResponse } from 'next/server'

// IP 限流存储（内存版，生产环境建议用 Redis）
const ipCallCounts = new Map<string, { count: number; date: string }>()

// 每个 IP 每天最多调用 50 次（防滥用）
const DAILY_LIMIT = 50

function getClientIp(request: Request): string {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0] ||
    request.headers.get('x-real-ip') ||
    '127.0.0.1'
  )
}

function checkRateLimit(ip: string): { allowed: boolean; remaining: number } {
  const today = new Date().toDateString()
  const record = ipCallCounts.get(ip)
  
  // 新的一天，重置计数
  if (!record || record.date !== today) {
    ipCallCounts.set(ip, { count: 1, date: today })
    return { allowed: true, remaining: DAILY_LIMIT - 1 }
  }
  
  // 检查是否超过限制
  if (record.count >= DAILY_LIMIT) {
    return { allowed: false, remaining: 0 }
  }
  
  // 增加计数
  record.count++
  return { allowed: true, remaining: DAILY_LIMIT - record.count }
}

export async function POST(request: Request) {
  try {
    // IP 限流检查
    const ip = getClientIp(request)
    const { allowed, remaining } = checkRateLimit(ip)
    
    if (!allowed) {
      return NextResponse.json(
        { 
          error: '今日调用次数已达上限（50次），请明天再试',
          remaining: 0
        },
        { status: 429 }
      )
    }
    
    const { topic, style } = await request.json()

    if (!topic) {
      return NextResponse.json(
        { error: '请输入主题' },
        { status: 400 }
      )
    }

    const styleMap: Record<string, string> = {
      curiosity: '制造悬念和好奇心',
      pain: '直击痛点',
      number: '使用数字',
      emotion: '情感共鸣',
      contrast: '对比反差',
    }

    const styleDesc = styleMap[style] || '制造悬念和好奇心'

    const completion = await fetch(process.env.DASHSCOPE_BASE_URL + '/chat/completions', {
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

    if (!completion.ok) {
      throw new Error('API 调用失败')
    }

    const data = await completion.json()
    const content = data.choices[0]?.message?.content || '[]'
    
    // 提取 JSON
    const jsonMatch = content.match(/\[[\s\S]*\]/)
    if (!jsonMatch) {
      throw new Error('无法解析返回内容')
    }

    const titles = JSON.parse(jsonMatch[0])

    return NextResponse.json({ 
      titles,
      remaining // 返回剩余次数
    })
  } catch (error) {
    console.error('生成失败:', error)
    return NextResponse.json(
      { error: '生成失败，请稍后重试' },
      { status: 500 }
    )
  }
}
