import React, { useEffect, useState } from 'react';
import axios from 'axios';

export function App() {
  const [accounts, setAccounts] = useState([]);
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [newAccountName, setNewAccountName] = useState('');

  const [selectedSession, setSelectedSession] = useState('');
  const [currentChatId, setCurrentChatId] = useState('');
  const [inputText, setInputText] = useState('');
  const [botMode, setBotMode] = useState(false);
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState([]);

  async function fetchAccounts() {
    setLoadingAccounts(true);
    try {
      const response = await axios.get('/api/accounts');
      setAccounts(response.data || []);
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('Failed to load accounts', error);
    } finally {
      setLoadingAccounts(false);
    }
  }

  useEffect(() => {
    fetchAccounts();
  }, []);

  useEffect(() => {
    let timerId;

    async function loadMessages() {
      if (!selectedSession || !currentChatId) {
        setMessages([]);
        return;
      }

      try {
        const response = await axios.get(
          `/api/chats/${encodeURIComponent(
            selectedSession,
          )}/${encodeURIComponent(currentChatId)}/messages`,
        );
        const serverMessages = response.data || [];
        const mapped =
          serverMessages
            .map((item) => {
              const text =
                item.body ||
                item.text ||
                item.caption ||
                (item.message && item.message.conversation) ||
                '';
              if (!text) {
                return null;
              }
              return {
                id: item.id || item.key?.id || `${item.timestamp}-${text}`,
                from: item.fromMe ? 'me' : 'peer',
                text: text,
                timestamp: new Date(
                  (item.timestamp || item.messageTimestamp || 0) * 1000,
                ).toISOString(),
                viaBot: false,
              };
            })
            .filter(Boolean)
            .sort((left, right) =>
              left.timestamp.localeCompare(right.timestamp),
            ) || [];
        setMessages(mapped);
      } catch (error) {
        // eslint-disable-next-line no-console
        console.error('Failed to load chat messages', error);
      }
    }

    loadMessages();

    if (selectedSession && currentChatId) {
      timerId = setInterval(loadMessages, 4000);
    }

    return () => {
      if (timerId) {
        clearInterval(timerId);
      }
    };
  }, [selectedSession, currentChatId]);

  async function handleAddAccount(event) {
    event.preventDefault();
    if (!newAccountName) {
      return;
    }

    try {
      await axios.post('/api/accounts', { name: newAccountName });
      setNewAccountName('');
      fetchAccounts();
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('Failed to add account', error);
    }
  }

  async function handleDeleteAccount(name) {
    if (!window.confirm(`确认删除账号 ${name} 吗？`)) {
      return;
    }

    try {
      await axios.delete(`/api/accounts/${encodeURIComponent(name)}`);
      if (selectedSession === name) {
        setSelectedSession('');
      }
      fetchAccounts();
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('Failed to delete account', error);
    }
  }

  async function handleSendMessage(event) {
    event.preventDefault();
    if (!selectedSession || !currentChatId || !inputText) {
      return;
    }

    setSending(true);
    const userMessage = {
      id: Date.now(),
      from: 'me',
      text: inputText,
      timestamp: new Date().toISOString(),
      viaBot: false,
    };
    setMessages((previous) => [...previous, userMessage]);

    try {
      if (botMode) {
        const response = await axios.post('/api/bot/send', {
          session: selectedSession,
          chatId: currentChatId,
          text: inputText,
        });
        const replyText = response.data?.reply || '';
        if (replyText) {
          const botMessage = {
            id: Date.now() + 1,
            from: 'bot',
            text: replyText,
            timestamp: new Date().toISOString(),
            viaBot: true,
          };
          setMessages((previous) => [...previous, botMessage]);
        }
      } else {
        const response = await axios.post('/api/messages/send', {
          session: selectedSession,
          chatId: currentChatId,
          text: inputText,
        });
        const sentText = response.data?.text || inputText;
        const serverEcho = {
          id: Date.now() + 2,
          from: 'server',
          text: `已通过 WAHA 发送：${sentText}`,
          timestamp: new Date().toISOString(),
          viaBot: false,
        };
        setMessages((previous) => [...previous, serverEcho]);
      }
    } catch (error) {
      const errorMessage = {
        id: Date.now() + 3,
        from: 'system',
        text: `发送失败: ${JSON.stringify(
          error.response?.data || error.message,
        )}`,
        timestamp: new Date().toISOString(),
        viaBot: false,
      };
      setMessages((previous) => [...previous, errorMessage]);
    } finally {
      setSending(false);
      setInputText('');
    }
  }

  return (
    <div className="app-root">
      <header className="app-header">
        <h1>WAHA 控制台</h1>
        <p>管理 WhatsApp 账号，人工 / Gemini 发送消息</p>
      </header>

      <main className="app-main">
        <section className="panel">
          <h2>账号管理</h2>

          <form className="form-row" onSubmit={handleAddAccount}>
            <input
              type="text"
              placeholder="新账号名称（例如：default）"
              value={newAccountName}
              onChange={(event) => setNewAccountName(event.target.value)}
            />
            <button type="submit">创建并启动</button>
          </form>

          <div className="accounts-list">
            <div className="list-header">
              <span>名称</span>
              <span>选择</span>
              <span>操作</span>
            </div>
            {loadingAccounts && <div>加载中...</div>}
            {!loadingAccounts &&
              accounts.map((account) => (
                <div key={account.name} className="list-row">
                  <span>{account.name}</span>
                  <span>
                    <input
                      type="radio"
                      name="session"
                      checked={selectedSession === account.name}
                      onChange={() => setSelectedSession(account.name)}
                    />
                  </span>
                  <span>
                    <button
                      type="button"
                      onClick={() => handleDeleteAccount(account.name)}
                    >
                      删除
                    </button>
                  </span>
                </div>
              ))}
          </div>
        </section>

        <section className="panel chat-panel">
          <h2>聊天</h2>

          <div className="chat-header-row">
            <div className="chat-header-item">
              <span>使用账号</span>
              <select
                value={selectedSession}
                onChange={(event) => setSelectedSession(event.target.value)}
              >
                <option value="">请选择账号</option>
                {accounts.map((account) => (
                  <option key={account.name} value={account.name}>
                    {account.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="chat-header-item">
              <span>Chat ID（手机号@c.us）</span>
              <input
                type="text"
                placeholder="例如：8613800138000@c.us"
                value={currentChatId}
                onChange={(event) => setCurrentChatId(event.target.value)}
              />
            </div>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={botMode}
                onChange={(event) => setBotMode(event.target.checked)}
              />
              使用 Gemini 自动回复
            </label>
          </div>

          <div className="chat-window">
            {messages.length === 0 && (
              <div className="chat-empty">
                还没有消息，选择账号和 Chat ID 后，在下方输入框开始对话。
              </div>
            )}
            {messages.map((message) => (
              <div
                key={message.id}
                className={`chat-bubble chat-bubble-${message.from}`}
              >
                <div className="chat-bubble-text">{message.text}</div>
                <div className="chat-bubble-meta">
                  {message.from === 'me'
                    ? '我'
                    : message.from === 'bot'
                    ? 'Gemini'
                    : '系统'}
                </div>
              </div>
            ))}
          </div>

          <form className="chat-input-row" onSubmit={handleSendMessage}>
            <textarea
              rows={2}
              placeholder="输入要发送的内容，回车发送（支持 Gemini 自动回复）"
              value={inputText}
              onChange={(event) => setInputText(event.target.value)}
            />
            <button type="submit" disabled={sending}>
              {sending ? '发送中...' : '发送'}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}

