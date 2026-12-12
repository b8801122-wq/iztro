import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { astro, version } from "./iztro/index";

const LanguageEnum = z.enum(["zh-TW", "zh-CN", "en-US", "ja-JP", "ko-KR", "vi-VN"]);
const AstroTypeEnum = z.enum(["heaven", "earth", "human"]);

function buildMcpServer() {
  const server = new McpServer({
    name: "iztro-mcp",
    version: version || "2.6.5",
  });

  // 1. 紫微斗數排盤（支援陽曆/農曆、天盤/地盤/人盤、多語系）
  server.tool(
    "iztro_get_astrolabe",
    "使用 iztro 引擎排出紫微斗數本命盤（支援陽曆 solar 或農曆 lunar、天盤 heaven / 地盤 earth / 人盤 human、繁簡中英日韓越六語系）",
    {
      type: z.enum(["solar", "lunar"]).default("solar").describe("曆法類型：solar（陽曆）或 lunar（農曆）"),
      dateStr: z.string().describe("出生日期字串，格式 YYYY-M-D 或 YYYY-MM-DD，例如 1980-7-16"),
      timeIndex: z
        .number()
        .int()
        .min(0)
        .max(12)
        .describe("出生時辰序號 0~12（0=早子00:00~01:00, 1=丑, 2=寅, 3=卯, 4=辰, 5=巳, 6=午, 7=未, 8=申, 9=酉, 10=戌, 11=亥, 12=晚子23:00~00:00）"),
      gender: z.enum(["男", "女", "male", "female"]).describe("性別：男 / 女（亦支援 male / female）"),
      isLeapMonth: z.boolean().optional().default(false).describe("農曆輸入時是否為閏月，預設 false"),
      fixLeap: z.boolean().optional().default(true).describe("是否調整閏月（前半月算上月、後半月算下月），預設 true"),
      astroType: AstroTypeEnum.optional().default("heaven").describe("盤型：heaven（天盤/本命盤）、earth（地盤/身宮起盤）、human（人盤/福德起盤）"),
      language: LanguageEnum.optional().default("zh-TW").describe("輸出語系，預設 zh-TW"),
    },
    async (params) => {
      const normalizedGender =
        params.gender === "male" ? "男" : params.gender === "female" ? "女" : params.gender;

      const astrolabe = astro.withOptions({
        type: params.type,
        dateStr: params.dateStr,
        timeIndex: params.timeIndex,
        gender: normalizedGender as any,
        isLeapMonth: params.isLeapMonth,
        fixLeap: params.fixLeap,
        astroType: params.astroType,
        language: params.language,
      });

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(astrolabe.toJSON(), null, 2),
          },
        ],
      };
    }
  );

  // 2. 紫微斗數運限查詢（大限、小限、流年、流月、流日、流時）
  server.tool(
    "iztro_get_horoscope",
    "取得指定目標日期與時辰的紫微斗數運限盤（大限 decadal、小限 age、流年 yearly、流月 monthly、流日 daily、流時 hourly 宫位與四化流耀）",
    {
      type: z.enum(["solar", "lunar"]).default("solar").describe("出生曆法類型：solar 或 lunar"),
      dateStr: z.string().describe("出生日期字串，格式 YYYY-M-D，例如 1980-7-16"),
      timeIndex: z.number().int().min(0).max(12).describe("出生時辰序號 0~12"),
      gender: z.enum(["男", "女", "male", "female"]).describe("性別：男 / 女 / male / female"),
      targetDate: z.string().describe("要查詢運限的目標陽曆日期，格式 YYYY-M-D，例如 2026-12-12"),
      targetTimeIndex: z.number().int().min(0).max(12).optional().describe("目標流日時辰序號 0~12（選填）"),
      isLeapMonth: z.boolean().optional().default(false).describe("出生農曆是否為閏月"),
      fixLeap: z.boolean().optional().default(true).describe("是否調整閏月"),
      astroType: AstroTypeEnum.optional().default("heaven").describe("盤型：heaven / earth / human"),
      language: LanguageEnum.optional().default("zh-TW").describe("輸出語系，預設 zh-TW"),
    },
    async (params) => {
      const normalizedGender =
        params.gender === "male" ? "男" : params.gender === "female" ? "女" : params.gender;

      const astrolabe = astro.withOptions({
        type: params.type,
        dateStr: params.dateStr,
        timeIndex: params.timeIndex,
        gender: normalizedGender as any,
        isLeapMonth: params.isLeapMonth,
        fixLeap: params.fixLeap,
        astroType: params.astroType,
        language: params.language,
      });

      const horoscope = astrolabe.horoscope(params.targetDate, params.targetTimeIndex);

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(horoscope.toJSON(), null, 2),
          },
        ],
      };
    }
  );

  // 3. 十年大限與連續流年一覽表
  server.tool(
    "iztro_get_decadal_and_yearly_list",
    "取得完整十二大限列表（起止虛歲、西元年區間、宮干支與四化）以及指定大限宮位的十年流年列表",
    {
      type: z.enum(["solar", "lunar"]).default("solar").describe("出生曆法類型：solar 或 lunar"),
      dateStr: z.string().describe("出生日期字串，格式 YYYY-M-D"),
      timeIndex: z.number().int().min(0).max(12).describe("出生時辰序號 0~12"),
      gender: z.enum(["男", "女", "male", "female"]).describe("性別：男 / 女 / male / female"),
      decadalPalaceName: z
        .string()
        .optional()
        .describe("選填：指定本命宮位名稱（如「命宮」「官祿」「財帛」），若提供則一併回傳該大限的 10 年流年明細"),
      isLeapMonth: z.boolean().optional().default(false),
      fixLeap: z.boolean().optional().default(true),
      language: LanguageEnum.optional().default("zh-TW"),
    },
    async (params) => {
      const normalizedGender =
        params.gender === "male" ? "男" : params.gender === "female" ? "女" : params.gender;

      const astrolabe = astro.withOptions({
        type: params.type,
        dateStr: params.dateStr,
        timeIndex: params.timeIndex,
        gender: normalizedGender as any,
        isLeapMonth: params.isLeapMonth,
        fixLeap: params.fixLeap,
        language: params.language,
      });

      const decadals = astrolabe.decadalList();
      const yearlies = params.decadalPalaceName
        ? astrolabe.yearlyList(params.decadalPalaceName as any)
        : undefined;

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                decadalList: decadals,
                yearlyList: yearlies,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  return server;
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type, Authorization, mcp-session-id, mcp-protocol-version",
        },
      });
    }

    if (url.pathname === "/mcp") {
      const server = buildMcpServer();
      const transport = new WebStandardStreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      await server.connect(transport);
      const response = await transport.handleRequest(request);
      const headers = new Headers(response.headers);
      headers.set("Access-Control-Allow-Origin", "*");
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    }

    return new Response(
      JSON.stringify({
        status: "ok",
        service: "iztro-mcp",
        version: version || "2.6.5",
        mcpEndpoint: `${url.origin}/mcp`,
        transport: "Streamable HTTP",
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      }
    );
  },
};
