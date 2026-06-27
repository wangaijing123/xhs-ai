import { NextRequest, NextResponse } from 'next/server'

// IP 限流存储（内存版，生产环境建议用 Redis）
const ipCallCounts = new Map<string, { count: number; date: string }>()

// 每个 IP 每天最多调用 10 次
const DAILY_LIMIT = 10

function getClientIp(request: Request): string {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0] ||
    request.headers.get('x-real-ip') ||
    '127.0.0.1'
  )
}

function getRemaining(ip: string): number {
  const today = new Date().toDateString()
  const record = ipCallCounts.get(ip)
  
  // 新的一天或首次访问
  if (!record || record.date !== today) {
    return DAILY_LIMIT
  }
  
  // 返回剩余次数
  return Math.max(0, DAILY_LIMIT - record.count)
}

export async function GET(request: NextRequest) {
  const ip = getClientIp(request)
  const remaining = getRemaining(ip)
  
  return NextResponse.json({
    success: true,
    remaining,
  })
}
