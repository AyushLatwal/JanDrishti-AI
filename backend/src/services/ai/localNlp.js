const POSITIVE_WORDS = [
  'good', 'great', 'best', 'excellent', 'helpful', 'thank', 'thanks', 'nice', 'amazing',
  'beneficial', 'success', 'approved', 'received', 'working', 'support', 'love', 'super',
  'badiya', 'badhiya', 'accha', 'achha', 'dhanyavad', 'shukriya', 'sahi', 'laabh', 'fayda',
  'अच्छा', 'बढ़िया', 'धन्यवाद', 'शुक्रिया', 'मदद', 'सही', 'लाभ', 'फायदा', 'मिला',
];

const NEGATIVE_WORDS = [
  'bad', 'worst', 'scam', 'fake', 'fraud', 'corrupt', 'corruption', 'delay', 'delayed',
  'pending', 'rejected', 'error', 'issue', 'problem', 'useless', 'waste', 'failed', 'cheat',
  'broken', 'horrible', 'poor', 'stopped', 'unemployed', 'bribe', 'missing', 'stuck',
  'nahi', 'nhi', 'bekar', 'ghatiya', 'barbad', 'pareshan', 'kab', 'ghotala', 'galat', 'loot',
  'खराब', 'घोटाला', 'समस्या', 'परेशान', 'नहीं', 'बंद', 'गलत', 'बेकार', 'बर्बाद', 'रिश्वत',
];

const NEGATION_WORDS = ['not', 'no', 'never', 'nahi', 'nhi', 'mat', 'na', 'नहीं', 'मत'];

const SPAM_PATTERNS = [
  /https?:\/\//i,
  /\b(subscribe|my channel|telegram|whatsapp|dm me|follow me|click here|earn money|promo)\b/i,
];

const GREETING_FILLER_PATTERNS = [
  /\b(good morning|good evening|good afternoon|good night|namaste|pranam|ram ram|radhe radhe|jai hind|jai bhim|jai shri)\b/i,
  /\b(nice video|good video|great video|best video|awesome video|helpful video|super video|very nice|very good|god bless|love from|watching from)\b/i,
  /^(hi|hello|hey|ok|okay|first|sir|sar|bhai|bhaiya|madam|mam)[\s,!.]*(sir|sar|ji|bhai|bhaiya|bro|good|nice|thanks|thank you)?[\s,!.]*$/i,
];

const CIVIC_KEYWORDS = [
  'scheme', 'yojana', 'yojna', 'govt', 'government', 'sarkar', 'pm', 'modi', 'awas', 'awaas',
  'pmay', 'kisan', 'ayushman', 'pmjay', 'mudra', 'surya', 'skill', 'pmkvy', 'card', 'list',
  'paisa', 'money', 'payment', 'installment', 'kist', 'bank', 'account', 'loan', 'subsidy',
  'apply', 'application', 'registration', 'form', 'portal', 'website', 'app', 'otp', 'kyc',
  'aadhar', 'aadhaar', 'eligible', 'eligibility', 'benefit', 'hospital', 'treatment', 'house',
  'ghar', 'job', 'training', 'certificate', 'delay', 'pending', 'rejected', 'approved',
  'scam', 'fake', 'fraud', 'corrupt', 'corruption', 'problem', 'issue', 'error', 'kab', 'kaise',
  'योजना', 'सरकार', 'आवास', 'पैसा', 'किस्त', 'आयुष्मान', 'लिस्ट', 'आवेदन', 'समस्या', 'लाभ',
];

export function isUnnecessaryComment(text = '') {
  if (!text) return true;
  if (SPAM_PATTERNS.some((rx) => rx.test(text))) return true;

  const cleaned = text.replace(/[^\p{L}\p{N}\s]/gu, ' ').trim();
  if (cleaned.length < 15) return true;

  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length < 4) return true;

  const lower = text.toLowerCase();
  const hasCivicContext = CIVIC_KEYWORDS.some((kw) => lower.includes(kw)) || text.includes('?');
  if (!hasCivicContext && words.length <= 10 && GREETING_FILLER_PATTERNS.some((rx) => rx.test(lower))) {
    return true;
  }

  return false;
}

export function isSensibleComment(text = '') {
  if (isUnnecessaryComment(text)) return false;
  const lower = text.toLowerCase();
  if (text.includes('?') || CIVIC_KEYWORDS.some((kw) => lower.includes(kw))) {
    return true;
  }
  const tokens = lower.replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
  return tokens.some((t) => POSITIVE_WORDS.includes(t) || NEGATIVE_WORDS.includes(t));
}

const TOPIC_KEYWORDS = [
  { topic: 'Payment & Benefit Delay', words: ['paisa', 'payment', 'installment', 'kist', 'account', 'bank', 'delay', 'pending', 'पैसा', 'किस्त'] },
  { topic: 'Eligibility & Registration', words: ['apply', 'registration', 'eligibility', 'eligible', 'form', 'document', 'aadhar', 'kyc', 'list', 'लिस्ट', 'आवेदन'] },
  { topic: 'Portal & Technical Issues', words: ['website', 'portal', 'server', 'error', 'otp', 'login', 'app', 'site'] },
  { topic: 'Employment & Placement', words: ['job', 'placement', 'rozgar', 'salary', 'training', 'certificate'] },
  { topic: 'Corruption & Verification', words: ['scam', 'fake', 'fraud', 'corrupt', 'bribe', 'ghotala', 'घोटाला', 'रिश्वत'] },
];

export function classifyLocally(text = '') {
  if (isUnnecessaryComment(text)) {
    return { relevant: false, sentiment: 'neutral', score: 0, topics: [], isQuestion: false, isComplaint: false };
  }

  const tokens = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);

  let pos = 0;
  let neg = 0;

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const prev = i > 0 ? tokens[i - 1] : '';
    const negated = NEGATION_WORDS.includes(prev);

    if (POSITIVE_WORDS.includes(token)) {
      if (negated) neg += 1;
      else pos += 1;
    } else if (NEGATIVE_WORDS.includes(token)) {
      if (negated) pos += 0.5;
      else neg += 1;
    }
  }

  let sentiment = 'neutral';
  let score = 0;
  if (pos > neg) {
    sentiment = 'positive';
    score = Math.min(1, Number(((pos - neg) * 0.25).toFixed(2)));
  } else if (neg > pos) {
    sentiment = 'negative';
    score = Math.max(-1, Number((-(neg - pos) * 0.25).toFixed(2)));
  }

  const lower = text.toLowerCase();
  const topics = TOPIC_KEYWORDS.filter((t) => t.words.some((w) => lower.includes(w)))
    .map((t) => t.topic)
    .slice(0, 3);

  const isQuestion = /\?|kaise|kab|kya|how|when|where|which|कब|कैसे|क्या/i.test(lower);
  const isComplaint = sentiment === 'negative';

  return { relevant: true, sentiment, score, topics, isQuestion, isComplaint };
}
