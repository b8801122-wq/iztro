import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';

import {
  buildChart,
  getPalaceData,
  getThreeDirections,
  getMutagens
} from './chart.js';

import { correctTaiwanTrueSolarTime } from './solar-time.js';

// 無狀態編碼：將排盤參數轉為 UTF-8 Base64URL 作為 chartId
function encodeChartId(args) {
  const json = JSON.stringify(args);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// 無狀態解碼：從 chartId 還原參數並即時計算盤面
function resolveChartFromId(chartId) {
  try {
    const base64 = chartId.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const args = JSON.parse(new TextDecoder().decode(bytes));
    return buildChart(args);
  } catch {
    throw new Error('無效或損毀的 chartId，請重新呼叫 generate_chart 產生命盤');
  }
}

function result(data) {
  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify(data, null, 2)
      }
    ]
  };
}

function errorResult(error) {
  return {
    isError: true,
    content: [
      {
        type: 'text',
        text: error instanceof Error ? error.message : String(error)
      }
    ]
  };
}

function registerTools(server) {
  // 1. 台灣真太陽時修正
  server.tool(
    'correct_solar_time',
    '依出生日期、時間及經度計算台灣真太陽時',
    {
      date: z.string().describe('日期，YYYY-MM-DD'),
      time: z.string().describe('時間，HH:mm'),
      longitude: z.number().describe('出生地經度，東經為正')
    },
    async (args) => {
      try {
        return result(correctTaiwanTrueSolarTime(args));
      } catch (error) {
        return errorResult(error);
      }
    }
  );

  // 2. 建立紫微斗數命盤（無狀態版）
  server.tool(
    'generate_chart',
    '依出生資料建立紫微斗數命盤，回傳完整 JSON 盤面',
    {
      birthDate: z.string().describe('出生日期，YYYY-MM-DD'),
      birthTime: z.string().describe('出生時間，HH:mm'),
      gender: z.enum(['男', '女']),
      longitude: z.number().describe('出生地經度'),
      calendar: z.enum(['solar', 'lunar']).default('solar'),
      isLeapMonth: z.boolean().default(false),
      fixLeap: z.boolean().default(true),
      targetDate: z.string().optional().describe('指定流年日期，YYYY-MM-DD')
    },
    async (args) => {
      try {
        const chartData = buildChart(args);
        const chartId = encodeChartId(args);

        return result({
          chartId,
          chart: chartData
        });
      } catch (error) {
        return errorResult(error);
      }
    }
  );

  // 3. 查詢指定宮位
  server.tool(
    'get_palace',
    '依 chartId 查詢命盤中的指定宮位資料',
    {
      chartId: z.string(),
      palaceName: z.string().describe('例如：命宮、夫妻宮、官祿宮')
    },
    async ({ chartId, palaceName }) => {
      try {
        const chartData = resolveChartFromId(chartId);
        return result(getPalaceData(chartData, palaceName));
      } catch (error) {
        return errorResult(error);
      }
    }
  );

  // 4. 查詢三方四正
  server.tool(
    'get_three_directions',
    '查詢指定宮位的三方四正資料',
    {
      chartId: z.string(),
      palaceName: z.string()
    },
    async ({ chartId, palaceName }) => {
      try {
        const chartData = resolveChartFromId(chartId);
        return result(getThreeDirections(chartData, palaceName));
      } catch (error) {
        return errorResult(error);
      }
    }
  );

  // 5. 查詢四化
  server.tool(
    'get_mutagens',
    '列出命盤中所有帶有四化標記的星曜',
    {
      chartId: z.string()
    },
    async ({ chartId }) => {
      try {
        const chartData = resolveChartFromId(chartId);
        return result(getMutagens(chartData));
      } catch (error) {
        return errorResult(error);
      }
    }
  );

  // 6. 查詢流年資料
  server.tool(
    'get_horoscope',
    '查詢命盤建立時指定的流年及流時資料',
    {
      chartId: z.string()
    },
    async ({ chartId }) => {
      try {
        const chartData = resolveChartFromId(chartId);
        return result({
          meta: chartData.meta,
          horoscope: chartData.horoscope
        });
      } catch (error) {
        return errorResult(error);
      }
    }
  );

  // 7. 命盤摘要分析資料
  server.tool(
    'analyze_chart',
    '整理命盤十二宮、主星、輔星、雜曜及四化資料，供後續分析',
    {
      chartId: z.string()
    },
    async ({ chartId }) => {
      try {
        const chartData = resolveChartFromId(chartId);
        return result({
          birth: chartData.birth,
          core: chartData.core,
          palaces: chartData.palaces.map((palace) => ({
            name: palace.name,
            heavenlyStem: palace.heavenlyStem,
            earthlyBranch: palace.earthlyBranch,
            majorStars: palace.majorStars,
            auxiliaryStars: palace.auxiliaryStars,
            miscellaneousStars: palace.miscellaneousStars,
            fourTransformations: palace.fourTransformations,
            shenSha: palace.shenSha
          })),
          dataNotes: chartData.dataNotes
        });
      } catch (error) {
        return errorResult(error);
      }
    }
  );
}

function createMcpServer() {
  const server = new McpServer({
    name: 'ziwei-chart-assistant',
    version: '0.1.0'
  });

  registerTools(server);
  return server;
}

// 統一為所有 Response 加上 CORS 標頭
function withCors(response, request) {
  const headers = new Headers(response.headers);
  const origin = request.headers.get('Origin');

  if (origin) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Vary', 'Origin');
  } else {
    headers.set('Access-Control-Allow-Origin', '*');
  }

  headers.set(
    'Access-Control-Allow-Headers',
    'Authorization, Content-Type, MCP-Protocol-Version, Last-Event-ID'
  );
  headers.set('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  headers.set('Access-Control-Expose-Headers', 'Mcp-Session-Id');

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

const LANDING_HTML = `<!doctype html>
<html lang="zh-Hant">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>紫微命盤 MCP Server</title>
    <style>
      :root { color-scheme: dark; font-family: ui-sans-serif, system-ui, sans-serif; }
      body { margin: 0; min-height: 100vh; background: #0b1020; color: #e8edf7; }
      main { max-width: 760px; margin: 0 auto; padding: 12vh 24px; }
      .eyebrow { color: #9faeea; letter-spacing: .14em; text-transform: uppercase; font-size: 12px; }
      h1 { font-size: clamp(38px, 8vw, 72px); line-height: 1; margin: 16px 0 24px; }
      p { color: #b6c0d4; font-size: 18px; line-height: 1.7; }
      code { color: #b9f5d0; background: #151d34; border: 1px solid #2c3a5c; border-radius: 8px; padding: 4px 8px; }
      .card { margin-top: 36px; padding: 22px; border: 1px solid #293657; border-radius: 16px; background: #11182c; }
      .status { color: #8ff0bd; }
      a { color: #b9c7ff; }
    </style>
  </head>
  <body>
    <main>
      <div class="eyebrow">iztro · Model Context Protocol</div>
      <h1>紫微命盤 MCP Server</h1>
      <p>提供真太陽時修正、紫微斗數排盤、宮位、三方四正、四化、流年與命盤摘要工具。</p>
      <div class="card">
        <p class="status">● Cloudflare Workers 邊緣節點運作中</p>
        <p>MCP Streamable HTTP endpoint：<code>/mcp</code></p>
        <p>Health check：<a href="/health">/health</a></p>
      </div>
    </main>
  </body>
</html>`;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // 處理 CORS 預檢請求
    if (request.method === 'OPTIONS') {
      return withCors(new Response(null, { status: 204 }), request);
    }

    // 首頁狀態頁面
    if (request.method === 'GET' && url.pathname === '/') {
      return withCors(
        new Response(LANDING_HTML, {
          headers: { 'Content-Type': 'text/html; charset=utf-8' }
        }),
        request
      );
    }

    // 健康檢查端點
    if (request.method === 'GET' && url.pathname === '/health') {
      return withCors(
        Response.json({
          ok: true,
          service: 'ziwei-chart-assistant',
          version: '0.1.0',
          runtime: 'cloudflare-workers'
        }),
        request
      );
    }

    // MCP Streamable HTTP 端點
    if (url.pathname === '/mcp') {
      if (request.method !== 'POST') {
        return withCors(
          new Response('Method Not Allowed', { status: 405 }),
          request
        );
      }

      // 驗證 Bearer Token（若環境變數有設定 MCP_API_KEY）
      const apiKey = env.MCP_API_KEY;
      if (apiKey && request.headers.get('Authorization') !== `Bearer ${apiKey}`) {
        return withCors(
          Response.json({ error: 'Unauthorized' }, { status: 401 }),
          request
        );
      }

      try {
        const server = createMcpServer();
        const transport = new WebStandardStreamableHTTPServerTransport({
          sessionIdGenerator: undefined
        });

        await server.connect(transport);
        const mcpResponse = await transport.handleRequest(request);
        return withCors(mcpResponse, request);
      } catch (error) {
        console.error('MCP request error:', error);
        return withCors(
          Response.json({ error: 'Internal server error' }, { status: 500 }),
          request
        );
      }
    }

    return withCors(new Response('Not Found', { status: 404 }), request);
  }
};
