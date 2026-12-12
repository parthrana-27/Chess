import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import { terminateNodeStockfish } from '../src/chess/stockfishNode.ts';
import {
  runCoachEvalSuite,
  type EvalRunMode,
  type EvalThinkingLevel,
} from '../src/eval/coachEvalRunner.ts';

function getArgValue(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  return undefined;
}

async function main() {
  const isLive = process.argv.includes('--live');
  const mode: EvalRunMode = isLive ? 'live' : 'offline';
  const thinkingRaw = getArgValue('--thinking')?.toUpperCase();
  const thinkingLevel: EvalThinkingLevel = thinkingRaw === 'MEDIUM' ? 'MEDIUM' : 'LOW';
  const depthRaw = Number.parseInt(getArgValue('--depth') ?? '10', 10);
  const depth = Number.isFinite(depthRaw) ? depthRaw : 10;
  const minPassRateRaw = Number.parseFloat(getArgValue('--min-pass-rate') ?? '0.75');
  const minPassRate = Number.isFinite(minPassRateRaw) ? minPassRateRaw : 0.75;

  let aiClient: GoogleGenAI | undefined;
  if (mode === 'live') {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      console.error('GEMINI_API_KEY is required for --live mode. Set it in .env or run without --live.');
      process.exitCode = 1;
      return;
    }
    aiClient = new GoogleGenAI({ apiKey });
  }

  const caseIdsArg = getArgValue('--cases');
  const caseIds = caseIdsArg ? caseIdsArg.split(',').map((s) => s.trim()).filter(Boolean) : undefined;

  console.log(
    `Running OpeningIQ Coach Eval (${mode}, thinking=${thinkingLevel}, stockfishDepth=d${depth})...`
  );

  const report = await runCoachEvalSuite({
    mode,
    thinkingLevel,
    depth,
    caseIds,
    aiClient,
    onCaseComplete: (r) => {
      const status = r.grade.passed ? 'PASS' : 'FAIL';
      const illegal = r.grade.illegalMoves.length > 0 ? ` | ILLEGAL: ${r.grade.illegalMoves.join(',')}` : '';
      console.log(
        `[${status}] ${r.id.padEnd(24)} score=${String(r.grade.score).padStart(3)} sections=${r.grade.sectionsMatched}/5 words=${String(r.grade.wordCount).padStart(3)} topMove=${r.grade.matchedTopMove ? 'yes' : 'no '} (${r.latencyMs}ms)${illegal}`
      );
      if (r.grade.notes.length > 0) {
        console.log(`       Notes: ${r.grade.notes.join('; ')}`);
      }
    },
  });

  console.log('---');
  console.log(
    `Summary: ${report.passedCases}/${report.totalCases} passed (${Math.round(report.passRate * 100)}%), avgScore=${report.averageScore}, avgLatency=${report.averageLatencyMs}ms`
  );

  const outDir = path.resolve(process.cwd(), 'eval-results');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, `coach-eval-${mode}.json`);
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(`Saved report to ${outPath}`);

  if (report.passRate < minPassRate) {
    console.error(`Pass rate ${report.passRate} fell below gate ${minPassRate}`);
    process.exitCode = 1;
  }
}

main()
  .catch((err) => {
    console.error('Eval runner failed:', err);
    process.exitCode = 1;
  })
  .finally(() => {
    terminateNodeStockfish();
  });
