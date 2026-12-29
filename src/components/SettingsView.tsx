import React, { useEffect, useState } from 'react';
import { Download, FolderOpen, Upload, Sparkles } from 'lucide-react';
import { AppData, AppSettings } from '../types';

interface SettingsViewProps {
  data: AppData;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onReplaceData: (newData: AppData) => void;
  onNotify: (msg: string) => void;
}

const AI_PRESETS = {
  deepseek: {
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat'
  },
  openai: {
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

  useEffect(() => {
    window.readFsrsApi?.getDataPath().then(setDataPath).catch(() => {});
  }, []);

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

        {/* AI Context Assistant */}
        <div className="card-panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <h3 style={{ margin: 0, fontSize: 15, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Sparkles size={16} color="var(--accent)" />
              AI 语境释义与长难句拆解（可选）
            </h3>
            <div className="row-gap">
              <button
                className="btn btn-sm"
                onClick={() =>
                  onUpdateSettings({
                    ai: {
                      ...settings.ai,
                      provider: 'deepseek',
                      ...AI_PRESETS.deepseek
                    }
                  })
                }
              >
                填入 DeepSeek 预设
              </button>
              <button
                className="btn btn-sm"
                onClick={() =>
                  onUpdateSettings({
                    ai: {
                      ...settings.ai,
                      provider: 'openai',
                      ...AI_PRESETS.openai
                    }
                  })
                }
              >
                填入 OpenAI 预设
              </button>
            </div>
          </div>

          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            不填也不影响日常查词与背诵；填入任何 OpenAI 兼容接口（如 DeepSeek、通义千问、OpenAI 等）后，可在阅读面板一键调用「AI 语境词义 + 雅思同义替换」与「AI 拆解长难句」。Key 仅保存在你本机。
          </div>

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
              placeholder="https://api.deepseek.com/v1"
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
                    ai: { ...settings.ai, apiKey: e.target.value, enabled: Boolean(e.target.value.trim()) }
                  })
                }
                placeholder="sk-..."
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
                placeholder="deepseek-chat"
              />
            </div>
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
