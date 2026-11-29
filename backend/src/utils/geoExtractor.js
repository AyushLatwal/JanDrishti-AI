const STATE_PATTERNS = [
  { state: 'Uttar Pradesh', patterns: [/\buttar pradesh\b/i, /\blucknow\b/i, /\bvaranasi\b/i, /\bkanpur\b/i, /\bagra\b/i, /\bprayagraj\b/i, /\bnoida\b/i, /\bghaziabad\b/i, /\bup\s+(?:govt|government|mein|me|se|ke)\b/i] },
  { state: 'Maharashtra', patterns: [/\bmaharashtra\b/i, /\bmumbai\b/i, /\bpune\b/i, /\bnagpur\b/i, /\bnashik\b/i, /\bthane\b/i] },
  { state: 'Bihar', patterns: [/\bbihar\b/i, /\bpatna\b/i, /\bgaya\b/i, /\bmuzaffarpur\b/i, /\bbhagalpur\b/i] },
  { state: 'West Bengal', patterns: [/\bwest bengal\b/i, /\bkolkata\b/i, /\bhowrah\b/i, /\bsiliguri\b/i, /\bdurgapur\b/i] },
  { state: 'Madhya Pradesh', patterns: [/\bmadhya pradesh\b/i, /\bbhopal\b/i, /\bindore\b/i, /\bjabalpur\b/i, /\bgwalior\b/i] },
  { state: 'Rajasthan', patterns: [/\brajasthan\b/i, /\bjaipur\b/i, /\bjodhpur\b/i, /\budaipur\b/i, /\bkota\b/i] },
  { state: 'Tamil Nadu', patterns: [/\btamil nadu\b/i, /\btamilnadu\b/i, /\bchennai\b/i, /\bcoimbatore\b/i, /\bmadurai\b/i] },
  { state: 'Karnataka', patterns: [/\bkarnataka\b/i, /\bbengaluru\b/i, /\bbangalore\b/i, /\bmysuru\b/i, /\bhubli\b/i] },
  { state: 'Gujarat', patterns: [/\bgujarat\b/i, /\bahmedabad\b/i, /\bsurat\b/i, /\bvadodara\b/i, /\brajkot\b/i] },
  { state: 'Andhra Pradesh', patterns: [/\bandhra pradesh\b/i, /\bandhra\b/i, /\bvisakhapatnam\b/i, /\bvijayawada\b/i, /\bamaravati\b/i] },
  { state: 'Telangana', patterns: [/\btelangana\b/i, /\bhyderabad\b/i, /\bwarangal\b/i] },
  { state: 'Odisha', patterns: [/\bodisha\b/i, /\borissa\b/i, /\bbhubaneswar\b/i, /\bcuttack\b/i] },
  { state: 'Kerala', patterns: [/\bkerala\b/i, /\bkochi\b/i, /\bthiruvananthapuram\b/i, /\bkozhikode\b/i] },
  { state: 'Jharkhand', patterns: [/\bjharkhand\b/i, /\branchi\b/i, /\bjamshedpur\b/i, /\bdhanbad\b/i] },
  { state: 'Assam', patterns: [/\bassam\b/i, /\bguwahati\b/i, /\bdibrugarh\b/i] },
  { state: 'Punjab', patterns: [/\bpunjab\b/i, /\bludhiana\b/i, /\bamritsar\b/i, /\bjalandhar\b/i] },
  { state: 'Haryana', patterns: [/\bharyana\b/i, /\bgurugram\b/i, /\bgurgaon\b/i, /\bfaridabad\b/i, /\brohtak\b/i] },
  { state: 'Chhattisgarh', patterns: [/\bchhattisgarh\b/i, /\braipur\b/i, /\bbilaspur\b/i] },
  { state: 'Uttarakhand', patterns: [/\buttarakhand\b/i, /\bdehradun\b/i, /\bharidwar\b/i] },
  { state: 'Himachal Pradesh', patterns: [/\bhimachal\b/i, /\bshimla\b/i] },
  { state: 'Delhi', patterns: [/\bdelhi\b/i, /\bnew delhi\b/i] },
  { state: 'Jammu & Kashmir', patterns: [/\bjammu\b/i, /\bkashmir\b/i, /\bsrinagar\b/i] },
  { state: 'Tripura', patterns: [/\btripura\b/i, /\bagartala\b/i] },
  { state: 'Manipur', patterns: [/\bmanipur\b/i, /\bimphal\b/i] },
  { state: 'Meghalaya', patterns: [/\bmeghalaya\b/i, /\bshillong\b/i] },
  { state: 'Goa', patterns: [/\bgoa\b/i, /\bpanaji\b/i] },
];

export const INDIAN_STATES = STATE_PATTERNS.map((s) => s.state);

export function extractIndianState(text) {
  if (!text) return null;
  for (const entry of STATE_PATTERNS) {
    if (entry.patterns.some((rx) => rx.test(text))) {
      return entry.state;
    }
  }
  return null;
}

