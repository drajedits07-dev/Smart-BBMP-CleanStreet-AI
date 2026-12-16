import { GoogleGenAI } from '@google/genai';

export interface WasteAnalysisResult {
  analysis_mode: 'gemini_live' | 'demo_mode';
  waste_detected: boolean;
  waste_categories: string[];
  overflow_detected: boolean;
  severity: 'Low' | 'Moderate' | 'High' | 'Critical';
  confidence: number | null;
  summary: string;
  recommended_action: string;
  disclaimer: string;
}

export function hasLiveGeminiKey(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY' && key.length > 10);
}

export async function analyzeWasteImage(params: {
  base64Data: string;
  mimeType: string;
  locationLabel: string;
  requestedMode: 'auto' | 'demo';
}): Promise<WasteAnalysisResult> {
  const liveAvailable = hasLiveGeminiKey();

  if (params.requestedMode === 'demo' || !liveAvailable) {
    return runDemoWasteSimulation(params.locationLabel);
  }

  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    store: false,
    system_instruction:
      'You are an urban sanitation inspection assistant for Bengaluru municipal waste management (BBMP). Analyze the provided street or waste photograph objectively. Identify visible waste types, whether a bin or dump site is overflowing, severity, a realistic model confidence score between 0 and 1, a concise 2-sentence summary, and a concrete civic cleanup recommendation.',
    input: [
      {
        type: 'image',
        mime_type: params.mimeType,
        data: params.base64Data,
      },
      {
        type: 'text',
        text: `Inspect this urban street photograph taken near "${params.locationLabel}". Classify visible waste categories, overflow status, severity, and recommended sanitation action.`,
      },
    ],
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          waste_detected: { type: 'boolean' },
          waste_categories: {
            type: 'array',
            items: { type: 'string' },
          },
          overflow_detected: { type: 'boolean' },
          severity: {
            type: 'string',
            enum: ['Low', 'Moderate', 'High', 'Critical'],
          },
          confidence: { type: 'number' },
          summary: { type: 'string' },
          recommended_action: { type: 'string' },
        },
        required: [
          'waste_detected',
          'waste_categories',
          'overflow_detected',
          'severity',
          'confidence',
          'summary',
          'recommended_action',
        ],
      },
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Gemini vision model returned an empty response.');
  }

  const parsed = JSON.parse(rawText) as {
    waste_detected: boolean;
    waste_categories: string[];
    overflow_detected: boolean;
    severity: 'Low' | 'Moderate' | 'High' | 'Critical';
    confidence: number;
    summary: string;
    recommended_action: string;
  };

  const clampedConfidence = Math.min(1, Math.max(0, Number(parsed.confidence) || 0));

  return {
    analysis_mode: 'gemini_live',
    waste_detected: Boolean(parsed.waste_detected),
    waste_categories: Array.isArray(parsed.waste_categories) ? parsed.waste_categories : [],
    overflow_detected: Boolean(parsed.overflow_detected),
    severity: parsed.severity || 'Moderate',
    confidence: Number(clampedConfidence.toFixed(2)),
    summary: parsed.summary,
    recommended_action: parsed.recommended_action,
    disclaimer:
      'Analyzed via Gemini Vision model (gemini-4-hydrogen). Human officer verification is required before dispatching an official complaint.',
  };
}

function runDemoWasteSimulation(locationLabel: string): WasteAnalysisResult {
  const lower = locationLabel.toLowerCase();
  const isDrain = lower.includes('drain') || lower.includes('lake') || lower.includes('bellandur');
  const isMarket = lower.includes('market') || lower.includes('shivaji');

  const categories = isDrain
    ? ['Single-Use Plastics', 'Packaging Film', 'Silt & Organic Debris']
    : isMarket
      ? ['Organic Produce Waste', 'Cardboard Cartons', 'Mixed Plastic Bags']
      : ['Plastic Bottles', 'Cardboard Packaging', 'Mixed Municipal Waste'];

  return {
    analysis_mode: 'demo_mode',
    waste_detected: true,
    waste_categories: categories,
    overflow_detected: true,
    severity: isDrain || isMarket ? 'Critical' : 'High',
    confidence: null,
    summary: `Demo Simulation Mode: Sample inspection for "${locationLabel}" flagged potential mixed municipal waste accumulation and bin overflow. No live camera feed or external computer-vision weights are connected in demo mode.`,
    recommended_action:
      'Verify photo manually and escalate to an official BBMP complaint for ward collection dispatch.',
    disclaimer:
      'Demo Mode Active: Confidence score is omitted because results are simulated rather than produced by a live trained vision model.',
  };
}
