const axios = require('axios');

// IP 限流存储（内存版，生产环境建议用 Redis）
const ipCallCounts = new Map();
const DAILY_LIMIT = 10;

function getClientIp(event) {
  const headers = event.headers || {};
  return headers['x-forwarded-for']?.split(',')[0] || 
         headers['x-real-ip'] || 
         '127.0.0.1';
}

function checkRateLimit(ip) {
  const today = new Date().toDateString();
  const record = ipCallCounts.get(ip);
  
  if (!record || record.date !== today) {
    ipCallCounts.set(ip, { count: 1, date: today });
    return { allowed: true, remaining: DAILY_LIMIT - 1 };
  }
  
  if (record.count >= DAILY_LIMIT) {
    return { allowed: false, remaining: 0 };
  }
  
  record.count++;
  return { allowed: true, remaining: DAILY_LIMIT - record.count };
}

exports.main_handler = async (event, context) => {
  try {
    // 获取客户端 IP
    const ip = getClientIp(event);
    const { allowed, remaining } = checkRateLimit(ip);
    
    if (!allowed) {
      return {
        statusCode: 429,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          error: '今日调用次数已达上限（10次），请明天再试',
          remaining: 0
        })
      };
    }

    // 解析请求体
    const body = JSON.parse(event.body || '{}');
    const { topic, style } = body;

    if (!topic) {
      return {
        statusCode: 400,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: '请输入主题' })
      };
    }

    // 调用通义千问 API
    const response = await axios.post(
      `${process.env.DASHSCOPE_BASE_URL}/chat/completions`,
      {
        model: 'qwen3.6-plus',
        messages: [
          {
            role: 'system',
            content: '你是小红书爆款标题专家，擅长创作吸引点击的标题。'
          },
          {
            role: 'user',
            content: `为"${topic}"创作10个小红书爆款标题。
要求：
- 每个标题15-25字
- 使用${style || '制造悬念和好奇心'}的技巧
- 口语化，有吸引力
- 避免使用"最"、"绝对"等限流词

直接返回JSON数组格式，每个元素是一个标题字符串：
["标题1", "标题2", ...]`
          }
        ],
        temperature: 0.8
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${process.env.DASHSCOPE_API_KEY}`
        }
      }
    );

    const content = response.data.choices[0]?.message?.content || '[]';
    
    // 提取 JSON
    const jsonMatch = content.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      throw new Error('无法解析返回内容');
    }

    const titles = JSON.parse(jsonMatch[0]);

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        titles,
        remaining
      })
    };
  } catch (error) {
    console.error('生成失败:', error);
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: '生成失败，请稍后重试' })
    };
  }
};
