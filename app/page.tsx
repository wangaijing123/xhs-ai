'use client';

import { useState, useEffect } from 'react';

const FREE_TRIAL_COUNT = 5;
const STORAGE_KEY = 'title-generator-trial';
const PAID_DAILY_LIMIT = 50;

export default function Home() {
  const [topic, setTopic] = useState('');
  const [style, setStyle] = useState('curiosity');
  const [titles, setTitles] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState<number | null>(null);
  const [isPaid, setIsPaid] = useState(false);
  const [showPaywall, setShowPaywall] = useState(false);
  const [dailyRemaining, setDailyRemaining] = useState<number | null>(null);
  const [totalRemaining, setTotalRemaining] = useState<number>(FREE_TRIAL_COUNT);

  // 初始化：读取本地存储
  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        const data = JSON.parse(stored);
        // 检查是否已付费
        if (data.isPaid) {
          setIsPaid(true);
        }
        // 读取使用次数
        if (data.usageCount !== undefined) {
          setTotalRemaining(Math.max(0, FREE_TRIAL_COUNT - data.usageCount));
        }
      } catch (e) {
        // ignore
      }
    }

    // 查询今日剩余次数
    fetch('/api/remaining')
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setDailyRemaining(data.remaining);
        }
      })
      .catch(err => console.error('查询剩余次数失败:', err));
  }, []);

  // 保存使用记录
  const saveUsage = (paid: boolean) => {
    const stored = localStorage.getItem(STORAGE_KEY);
    const data = stored ? JSON.parse(stored) : {};
    data.isPaid = paid;
    if (!paid) {
      data.usageCount = (data.usageCount || 0) + 1;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  };

  const canUse = () => {
    return isPaid || totalRemaining > 0;
  };

  const generate = async () => {
    if (!topic.trim()) {
      alert('请输入主题');
      return;
    }

    if (!canUse()) {
      setShowPaywall(true);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic, style }),
      });

      const data = await res.json();
      
      // 更新剩余次数
      if (data.remaining !== undefined) {
        setDailyRemaining(data.remaining);
      }
      
      if (data.titles) {
        setTitles(data.titles);
        // 更新总剩余次数
        if (!isPaid) {
          const stored = localStorage.getItem(STORAGE_KEY);
          const savedData = stored ? JSON.parse(stored) : {};
          savedData.usageCount = (savedData.usageCount || 0) + 1;
          localStorage.setItem(STORAGE_KEY, JSON.stringify(savedData));
          setTotalRemaining(Math.max(0, FREE_TRIAL_COUNT - savedData.usageCount));
        }
      } else if (res.status === 429) {
        // 限流错误
        alert(data.error || '今日调用次数已达上限，请明天再试');
        setDailyRemaining(0);
      } else {
        alert(data.error || '生成失败');
      }
    } catch (error) {
      alert('生成失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  const copy = (text: string, index: number) => {
    navigator.clipboard.writeText(text);
    setCopied(index);
    setTimeout(() => setCopied(null), 2000);
  };

  const activate = () => {
    const code = prompt('请输入激活码：');
    if (code === 'XHS2026') {
      setIsPaid(true);
      const stored = localStorage.getItem(STORAGE_KEY);
      const data = stored ? JSON.parse(stored) : {};
      data.isPaid = true;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      setShowPaywall(false);
      alert('激活成功！永久免费使用，每天可生成 50 次');
    } else if (code) {
      alert('激活码无效');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-pink-50 to-red-50">
      <div className="container mx-auto px-4 py-12">
        <header className="text-center mb-12">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">
            🔥 小红书爆款标题生成器
          </h1>
          <p className="text-gray-600">
            输入主题，AI 帮你生成 10 个吸引人的标题
          </p>
          {!isPaid && totalRemaining > 0 && (
            <p className="text-sm text-pink-500 mt-2">
              🎁 免费试用中 · 剩余 {totalRemaining} 次
            </p>
          )}
          {!isPaid && totalRemaining === 0 && (
            <p className="text-sm text-red-500 mt-2">
              ⚠️ 免费次数已用完
            </p>
          )}
          {isPaid && (
            <p className="text-sm text-green-500 mt-2">
              ✅ 已激活 · 永久免费使用
            </p>
          )}
        </header>

        <div className="max-w-2xl mx-auto">
          <div className="bg-white rounded-2xl shadow-lg p-6 mb-8">
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                主题
              </label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="例如：防晒霜测评、咖啡店推荐、穿搭分享"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent"
                onKeyPress={(e) => e.key === 'Enter' && generate()}
              />
            </div>

            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                标题风格
              </label>
              <select
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500"
              >
                <option value="curiosity">制造悬念</option>
                <option value="pain">直击痛点</option>
                <option value="number">数字吸引</option>
                <option value="emotion">情感共鸣</option>
                <option value="contrast">对比反差</option>
              </select>
            </div>

            <button
              onClick={generate}
              disabled={loading}
              className="w-full bg-gradient-to-r from-red-500 to-pink-500 text-white font-bold py-3 rounded-lg hover:from-red-600 hover:to-pink-600 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  AI 正在创作中，预计 1-3 分钟...
                </span>
              ) : '生成 10 个标题'}
            </button>

            <p className="text-xs text-gray-500 text-center mt-2">
              💡 免费 5 次 · 付费 9.9 元永久使用（每天 50 次）
            </p>

            {loading && (
              <div className="mt-4 p-4 bg-pink-50 rounded-lg text-center">
                <p className="text-sm text-pink-600">🎨 AI 正在分析爆款标题规律，为您量身定制...</p>
                <div className="mt-2 flex justify-center gap-1">
                  <span className="w-2 h-2 bg-pink-400 rounded-full animate-bounce" style={{animationDelay: '0ms'}} />
                  <span className="w-2 h-2 bg-pink-400 rounded-full animate-bounce" style={{animationDelay: '150ms'}} />
                  <span className="w-2 h-2 bg-pink-400 rounded-full animate-bounce" style={{animationDelay: '300ms'}} />
                </div>
              </div>
            )}

            {/* 今日剩余次数提示 */}
            {isPaid && dailyRemaining !== null && (
              <div className="mt-4 p-3 bg-gray-50 rounded-lg text-center">
                <p className="text-sm text-gray-600">
                  {dailyRemaining > 0 ? (
                    <>📊 今日还可生成 <span className="font-bold text-green-500">{dailyRemaining}</span> 次</>
                  ) : (
                    <>⚠️ 今日次数已用完，明天再来吧</>
                  )}
                </p>
              </div>
            )}
          </div>

          {titles.length > 0 && (
            <div className="bg-white rounded-2xl shadow-lg p-6">
              <h2 className="text-xl font-bold mb-4">✨ 生成的标题</h2>
              <div className="space-y-3">
                {titles.map((title, index) => (
                  <div
                    key={index}
                    className="flex items-center justify-between p-4 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
                  >
                    <span className="flex-1 text-gray-800">{title}</span>
                    <button
                      onClick={() => copy(title, index)}
                      className="ml-4 px-3 py-1 bg-white border border-gray-300 rounded-md hover:bg-gray-50 text-sm transition-colors"
                    >
                      {copied === index ? '✓ 已复制' : '复制'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 付费弹窗 */}
        {showPaywall && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-2xl p-8 max-w-md mx-4">
              <h2 className="text-2xl font-bold text-gray-900 mb-4">免费次数已用完</h2>
              <p className="text-gray-600 mb-6">
                解锁永久使用仅需 ¥9.9，每天可生成 50 次
              </p>
              
              <div className="bg-pink-50 rounded-lg p-4 mb-6">
                <p className="text-sm font-medium text-gray-900 mb-3">支付步骤：</p>
                <div className="text-center mb-4">
                  <img src="/qrcode.jpg" alt="微信收款码" className="mx-auto w-48 h-auto rounded-lg shadow-md" />
                </div>
                <div className="space-y-2 text-sm text-gray-600">
                  <p>1️⃣ 微信扫码支付 ¥9.9</p>
                  <p>2️⃣ 截图支付记录，添加微信：<span className="font-mono font-bold text-red-500">13120183991</span></p>
                  <p>3️⃣ 我发送激活码给您，点击下方「输入激活码」即可永久使用</p>
                </div>
              </div>

              <div className="space-y-3">
                <button
                  onClick={activate}
                  className="w-full bg-gradient-to-r from-red-500 to-pink-500 text-white font-bold py-3 rounded-lg hover:from-red-600 hover:to-pink-600 transition-all"
                >
                  输入激活码
                </button>
                <button
                  onClick={() => setShowPaywall(false)}
                  className="w-full bg-gray-100 text-gray-700 font-medium py-3 rounded-lg hover:bg-gray-200 transition-all"
                >
                  稍后再说
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 推荐工具 */}
        <div className="max-w-2xl mx-auto mt-8 bg-white rounded-2xl shadow-lg p-6">
          <h2 className="text-xl font-bold mb-4">🔧 推荐工具</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <a
              href="https://www.aliyun.com/minisite/goods?userCode=nrbq6fwz"
              target="_blank"
              rel="noopener noreferrer"
              className="p-4 border border-gray-200 rounded-lg hover:border-red-500 transition-colors"
            >
              <h3 className="font-bold mb-2">通义千问</h3>
              <p className="text-sm text-gray-600">阿里AI助手，写文案找灵感</p>
            </a>
            <a
              href="https://cursor.sh"
              target="_blank"
              rel="noopener noreferrer"
              className="p-4 border border-gray-200 rounded-lg hover:border-red-500 transition-colors"
            >
              <h3 className="font-bold mb-2">Cursor</h3>
              <p className="text-sm text-gray-600">AI 编程神器，写代码像聊天</p>
            </a>
            <a
              href="https://jimeng.jianying.com"
              target="_blank"
              rel="noopener noreferrer"
              className="p-4 border border-gray-200 rounded-lg hover:border-red-500 transition-colors"
            >
              <h3 className="font-bold mb-2">即梦 AI</h3>
              <p className="text-sm text-gray-600">字节出品，AI 绘画神器</p>
            </a>
          </div>
        </div>

        <footer className="text-center mt-12 text-gray-500 text-sm">
          <p>由 AI 驱动 · 让创作更简单</p>
        </footer>
      </div>
    </div>
  );
}
