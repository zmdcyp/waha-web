import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import axios from 'axios';
import { GoogleGenerativeAI } from '@google/generative-ai';

const app = express();
const port = process.env.WEB_SERVER_PORT || 4000;

const WAHA_BASE_URL = process.env.WAHA_BASE_URL || 'http://localhost:3000';
const WAHA_API_KEY = process.env.WAHA_API_KEY || '666';

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-1.5-flash';

app.use(cors());
app.use(express.json());
app.use(morgan('dev'));

function wahaClient() {
  const client = axios.create({
    baseURL: WAHA_BASE_URL,
    headers: {
      'X-Api-Key': WAHA_API_KEY,
      'Content-Type': 'application/json',
    },
  });

  return client;
}

app.get('/api/accounts', async (_req, res) => {
  try {
    const response = await wahaClient().get('/api/sessions');
    res.json(response.data);
  } catch (error) {
    res
      .status(error.response?.status || 500)
      .json({ message: 'Failed to list accounts', error: error.message });
  }
});

app.post('/api/accounts', async (req, res) => {
  const name = req.body?.name;

  if (!name) {
    res.status(400).json({ message: 'name is required' });
    return;
  }

  try {
    await wahaClient().post('/api/sessions', { name: name });
  } catch (error) {
    if (error.response?.status !== 422) {
      res
        .status(error.response?.status || 500)
        .json({ message: 'Failed to create session', error: error.message });
      return;
    }
  }

  try {
    const path = `/api/sessions/${encodeURIComponent(name)}/start`;
    const response = await wahaClient().post(path, {});
    res.json(response.data);
  } catch (error) {
    res
      .status(error.response?.status || 500)
      .json({ message: 'Failed to start session', error: error.message });
  }
});

app.delete('/api/accounts/:name', async (req, res) => {
  const name = req.params.name;

  try {
    const path = `/api/sessions/${encodeURIComponent(name)}`;
    const response = await wahaClient().delete(path);
    res.json(response.data);
  } catch (error) {
    res
      .status(error.response?.status || 500)
      .json({ message: 'Failed to delete session', error: error.message });
  }
});

app.post('/api/messages/send', async (req, res) => {
  const session = req.body?.session;
  const chatId = req.body?.chatId;
  const text = req.body?.text;

  if (!session || !chatId || !text) {
    res
      .status(400)
      .json({ message: 'session, chatId and text are required' });
    return;
  }

  try {
    const payload = {
      session: session,
      chatId: chatId,
      text: text,
    };
    const response = await wahaClient().post('/api/sendText', payload);
    res.json(response.data);
  } catch (error) {
    res
      .status(error.response?.status || 500)
      .json({ message: 'Failed to send message', error: error.message });
  }
});

app.get('/api/chats/:session/:chatId/messages', async (req, res) => {
  const session = req.params.session;
  const chatId = req.params.chatId;

  if (!session || !chatId) {
    res.status(400).json({ message: 'session and chatId are required' });
    return;
  }

  try {
    const path = `/api/${encodeURIComponent(session)}/chats/${encodeURIComponent(
      chatId,
    )}/messages`;
    const response = await wahaClient().get(path, {
      params: {
        limit: 50,
      },
    });
    res.json(response.data);
  } catch (error) {
    res
      .status(error.response?.status || 500)
      .json({ message: 'Failed to get chat messages', error: error.message });
  }
});

async function generateGeminiText(prompt) {
  if (!GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured');
  }

  const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);
  const model = genAI.getGenerativeModel({ model: GEMINI_MODEL });
  const result = await model.generateContent(prompt);
  const text = result.response.text();
  return text;
}

app.post('/api/bot/send', async (req, res) => {
  const session = req.body?.session;
  const chatId = req.body?.chatId;
  const userText = req.body?.text;

  if (!session || !chatId || !userText) {
    res
      .status(400)
      .json({ message: 'session, chatId and text are required' });
    return;
  }

  try {
    const prompt = `User message from WhatsApp:\n\n${userText}\n\nReply in a friendly and concise way.`;
    const reply = await generateGeminiText(prompt);

    const payload = {
      session: session,
      chatId: chatId,
      text: reply,
    };

    const response = await wahaClient().post('/api/sendText', payload);

    res.json({
      reply: reply,
      wahaResponse: response.data,
    });
  } catch (error) {
    res
      .status(error.response?.status || 500)
      .json({ message: 'Failed to send bot message', error: error.message });
  }
});

app.listen(port, () => {
  // eslint-disable-next-line no-console
  console.log(`Web server listening on http://localhost:${port}`);
});

