const POSITIVE_WORDS = [
  'good', 'great', 'best', 'excellent', 'helpful', 'thank', 'thanks', 'nice', 'amazing',
  'beneficial', 'success', 'approved', 'received', 'working', 'support', 'love', 'super',
  'badiya', 'badhiya', 'accha', 'achha', 'dhanyavad', 'shukriya', 'sahi', 'laabh', 'fayda',
];

const NEGATIVE_WORDS = [
  'bad', 'worst', 'scam', 'fake', 'fraud', 'corrupt', 'corruption', 'delay', 'delayed',
  'pending', 'rejected', 'error', 'issue', 'problem', 'useless', 'waste', 'failed', 'cheat',
  'broken', 'horrible', 'poor', 'stopped', 'not working', 'no job', 'unemployed',
  'nahi', 'nhi', 'bekar', 'ghatiya', 'barbad', 'pareshan', 'kab', 'ghotala', 'band', 'galat',
];

const SPAM_PATTERNS = [
  /https?:\/\//i,
  /\b(subscribe|my channel|telegram|whatsapp|dm me|follow me|click here|earn money)\b/i,
];

const TOPIC_KEYWORDS = [
  { topic: 'Payment & Benefit Delay', words: ['paisa', 'payment', 'installment', 'kist', 'account', 'bank', 'delay', 'pending'] },
  { topic: 'Eligibility & Registration', words: ['apply', 'registration', 'eligibility', 'eligible', 'form', 'document', 'aadhar', 'kyc'] },
  { topic: 'Portal & Technical Issues', words: ['website', 'portal', 'server', 'error', 'otp', 'login', 'app', 'site'] },
  { topic: 'Employment & Placement', words: ['job', 'placement', 'rozgar', 'salary', 'training', 'certificate'] },
  { topic: 'Corruption & Verification', words: ['scam', 'fake', 'fraud', 'corrupt', 'bribe', 'ghotala'] },
];

export function classifyLocally(text = '') {
  const lower = text.toLowerCase();
  const isSpam = SPAM_PATTERNS.some((rx) => rx.test(lower)) || lower.trim().length < 12;

  let pos = 0;
  let neg = 0;
  for (const w of POSITIVE_WORDS) {
    if (lower.includes(w)) pos += 1;
  }
  for (const w of NEGATIVE_WORDS) {
    if (lower.includes(w)) neg += 1;
  }

  let sentiment = 'neutral';
  let score = 0;
  if (pos > neg) {
    sentiment = 'positive';
    score = Math.min(1, Number((pos * 0.25).toFixed(2)));
  } else if (neg > pos) {
    sentiment = 'negative';
    score = Math.max(-1, Number((-neg * 0.25).toFixed(2)));
  }

  const topics = TOPIC_KEYWORDS.filter((t) => t.words.some((w) => lower.includes(w)))
    .map((t) => t.topic)
    .slice(0, 3);

  const isQuestion = /\?|kaise|kab|kya|how|when|where|which/i.test(lower);
  const isComplaint = sentiment === 'negative';

  return { relevant: !isSpam, sentiment, score, topics, isQuestion, isComplaint };
}
