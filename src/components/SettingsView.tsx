import React, { useEffect, useState } from 'react';
import { Download, FolderOpen, Upload, Sparkles, PlugZap } from 'lucide-react';
import { AiConfig, AppData, AppSettings } from '../types';

interface SettingsViewProps {
  data: AppData;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onReplaceData: (newData: AppData) => void;
  onNotify: (msg: string) => void;
}

const AI_PRESETS: Record<
  Exclude<AiConfig['provider'], 'custom'>,
  { label: string; baseUrl: string; model: string }
> = {
  zhipu: {
    label: '智谱 GLM-4-Flash（免费）',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4-flash'
  },
  deepseek: {
    label: 'DeepSeek（高性价比）',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat'
  },
  siliconflow: {
    label: '硅基流动 SiliconFlow',
    baseUrl: 'https://api.siliconflow.cn/v1',
    model: 'Qwen/Qwen2.5-7B-Instruct'
  },
  qwen: {
    label: '通义千问 Qwen',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus'
  },
  openai: {
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini'
  }
};

export const SettingsView: React.FC<SettingsViewProps> = ({
  data,
  onUpdateSettings,
  onReplaceData,
  onNotify
}) => {
  const { settings } = data;
  const [dataPath, setDataPath] = useState<string>('');
  const [testingAi, setTestingAi] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    window.readFsrsApi?.getDataPath().then(setDataPath).catch(() => {});
  }, []);

  async function handleTestAi() {
    if (!window.readFsrsApi) return;
    if (!settings.ai.apiKey.trim()) {
      onNotify('请先填入 API Key 再测试');
      return;
    }
    setTestingAi(true);
    setTestResult(null);
    try {
      const res = await window.readFsrsApi.aiTestConnection(settings.ai);
      setTestResult(res);
    } finally {
      setTestingAi(false);
    }
  }

  async function handleBackup() {
    if (!window.readFsrsApi) return;
    const res = await window.readFsrsApi.exportBackup(
      JSON.stringify(data, null, 2)
    );
    if (!res.canceled) {
      onNotify('本地 JSON 备份导出成功');
    }
  }

  async function handleRestore() {
    if (!window.readFsrsApi) return;
    try {
      const res = await window.readFsrsApi.importBackup();
      if (!res.canceled && res.data?.articles && res.data?.vocab) {
        onReplaceData(res.data);
        onNotify('已成功从备份恢复数据');
      }
    } catch {
      onNotify('备份文件格式无效，恢复失败');
    }
  }

  return (
    <div className="page-scroll">
      <div className="page-container" style={{ maxWidth: 760, display: 'flex', flexDirection: 'column', gap: 18 }}>
        <h2 style={{ margin: 0, fontSize: 20 }}>偏好与 FSRS 设置</h2>

        {/* Speech & FSRS */}
        <div className="card-panel" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h3 style={{ margin: 0, fontSize: 15 }}>发音与 FSRS 记忆参数</h3>

          <div className="row-gap" style={{ gap: 18 }}>
            <div style={{ flex: 1 }}>
              <div className="field-label">默认口音（雅思推荐英音）</div>
              <select
                className="select-input"
                value={settings.accent}
                onChange={(e) =>
                  onUpdateSettings({ accent: e.target.value as 'uk' | 'us' })
                }
              >
                <option value="uk">英式英语 (UK · 雅思听力高频)</option>
                <option value="us">美式英语 (US)</option>
              </select>
            </div>

            <div style={{ flex: 1 }}>
              <div className="field-label">默认原句朗读语速</div>
              <select
                className="select-input"
                value={String(settings.speechRate)}
                onChange={(e) =>
                  onUpdateSettings({ speechRate: Number(e.target.value) })
                }
              >
                <option value="0.75">0.75x（慢速精听 / 跟读）</option>
                <option value="0.9">0.9x（略慢清晰）</option>
                <option value="1">1.0x（正常语速）</option>
                <option value="1.1">1.1x（进阶加速）</option>
              </select>
            </div>
          </div>

          <div>
            <div className="field-label">
              <span>FSRS 目标记忆留存率（Desired Retention）</span>
              <strong>{Math.round(settings.targetRetention * 100)}%</strong>
            </div>
            <input
              type="range"
              min={0.8}
              max={0.95}
              step={0.01}
              value={settings.targetRetention}
              onChange={(e) =>
                onUpdateSettings({ targetRetention: Number(e.target.value) })
              }
              style={{ width: '100%' }}
            />
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
              推荐 <strong>90%</strong>：既能把长期记住率维持在 90%，又不会造成每天复习量爆炸；临近考试冲刺可调高到 92%–94%。
            </div>
          </div>
        </div>

        {/* AI Context Assistant & Academic Translation */}
        <div className="card-panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h3 style={{ margin: 0, fontSize: 15, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Sparkles size={16} color="var(--accent)" />
            AI 精翻、AI 助记与长难句拆解（国内直连，无需代理）
          </h3>

          <div className="row-gap" style={{ gap: 6 }}>
            {(
              Object.entries(AI_PRESETS) as Array<
                [Exclude<AiConfig['provider'], 'custom'>, { label: string; baseUrl: string; model: string }]
              >
            ).map(([key, preset]) => (
              <button
                key={key}
                type="button"
                className={`btn btn-sm ${settings.ai.provider === key ? 'btn-soft' : ''}`}
                onClick={() =>
                  onUpdateSettings({
                    ai: {
                      ...settings.ai,
                      provider: key,
                      baseUrl: preset.baseUrl,
                      model: preset.model
                    }
                  })
                }
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.6 }}>
            推荐：<strong>零成本</strong>首选 <strong>智谱 GLM-4-Flash</strong>（完全免费、国内直连）；追求<strong>最高学术翻译与助记质量</strong>首选 <strong>DeepSeek</strong>（充几块钱够用整个备考期）。Key 仅保存在你的本机。
          </div>

          <label className="check-label" style={{ fontSize: 13, fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={settings.ai.useForTranslation !== false}
              onChange={(e) =>
                onUpdateSettings({
                  ai: { ...settings.ai, useForTranslation: e.target.checked }
                })
              }
            />
            整句翻译 / 段落双语对照 / 英文释义翻译 优先使用 AI 精翻（已填 Key 时生效，国内直连不卡顿）
          </label>

          <div>
            <div className="field-label">API Base URL</div>
            <input
              className="text-input"
              value={settings.ai.baseUrl}
              onChange={(e) =>
                onUpdateSettings({
                  ai: { ...settings.ai, baseUrl: e.target.value }
                })
              }
              placeholder="https://open.bigmodel.cn/api/paas/v4"
            />
          </div>

          <div className="row-gap">
            <div style={{ flex: 2 }}>
              <div className="field-label">API Key</div>
              <input
                type="password"
                className="text-input"
                value={settings.ai.apiKey}
                onChange={(e) =>
                  onUpdateSettings({
                    ai: {
                      ...settings.ai,
                      apiKey: e.target.value,
                      enabled: Boolean(e.target.value.trim())
                    }
                  })
                }
                placeholder="粘贴你的 API Key..."
              />
            </div>
            <div style={{ flex: 1 }}>
              <div className="field-label">模型名称</div>
              <input
                className="text-input"
                value={settings.ai.model}
                onChange={(e) =>
                  onUpdateSettings({
                    ai: { ...settings.ai, model: e.target.value }
                  })
                }
                placeholder="glm-4-flash / deepseek-chat"
              />
            </div>
          </div>

          <div className="row-gap">
            <button
              type="button"
              className="btn btn-sm btn-primary"
              disabled={testingAi}
              onClick={handleTestAi}
            >
              <PlugZap size={14} />
              {testingAi ? '正在测试连接与试翻...' : '测试 API 连通性'}
            </button>
            {testResult && (
              <span
                style={{
                  fontSize: 12,
                  color: testResult.ok ? '#16a34a' : 'var(--danger)',
                  fontWeight: 600
                }}
              >
                {testResult.message}
              </span>
            )}
          </div>
        </div>

        {/* Local Data & Backup */}
        <div className="card-panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h3 style={{ margin: 0, fontSize: 15 }}>本地数据持久化与备份</h3>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', wordBreak: 'break-all' }}>
            数据文件位置：{dataPath || '本地 data/read-fsrs-data.json'}
          </div>
          <div className="row-gap">
            <button
              className="btn"
              onClick={() => window.readFsrsApi?.openDataFolder()}
            >
              <FolderOpen size={15} />
              打开数据文件夹
            </button>
            <button className="btn" onClick={handleBackup}>
              <Download size={15} />
              导出 JSON 备份
            </button>
            <button className="btn" onClick={handleRestore}>
              <Upload size={15} />
              从备份恢复
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
