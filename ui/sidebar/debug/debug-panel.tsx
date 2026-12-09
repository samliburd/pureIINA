import React, { memo, useEffect, useState } from 'react';
import { DiagnosticsSnapshot, IPCDiagnosticsMessage, SubtitleBurnTrackSummary } from '../../../src/types';
import { copyTextToClipboard } from '../lib/clipboard-copy';
import { onBackendMessage, postToBackend } from '../../shared/webview-ipc';

/** One label/value line in a Debug panel section. A null value renders as an em dash. */
interface DebugRow {
  label: string;
  value: string | null;
  /** Paths and URLs: monospace and allowed to wrap anywhere. */
  isPath?: boolean;
  tone?: 'valid' | 'invalid';
}

interface DebugSection {
  title: string;
  rows: DebugRow[];
}

export interface DebugPanelProps {
  videoFrame: { x: number; y: number; width: number; height: number } | null;
  videoScale: number;
  videoOffset: { x: number; y: number };
  startTime: string;
  endTime: string;
  useCrop: boolean;
  cropString: string;
  burnSubtitles: boolean;
  subtitleTrack: SubtitleBurnTrackSummary | null;
  /** Changes whenever export settings or the input change; re-reads diagnostics while open. */
  refreshKey: string;
}

const EMPTY_VALUE = '—';

function formatBytes(bytes: number | null): string | null {
  if (bytes === null) return null;
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`;
}

function formatSeconds(seconds: number | null): string | null {
  if (seconds === null) return null;
  const total = Math.max(0, seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  // No String.prototype.padStart: the webview targets Safari 9.
  const pad = (n: number) => (n < 10 ? `0${n}` : String(n));
  return `${pad(h)}:${pad(m)}:${s < 10 ? '0' : ''}${s.toFixed(3)}`;
}

function formatBitrate(bitsPerSecond: number | undefined): string | null {
  if (!bitsPerSecond) return null;
  return bitsPerSecond >= 1e6 ? `${(bitsPerSecond / 1e6).toFixed(1)} Mbps` : `${Math.round(bitsPerSecond / 1000)} kbps`;
}

/** Parses the sidebar's "HH:MM:SS.mmm" trim times; null when unset or malformed. */
function parseTrimTime(value: string): number | null {
  const match = /^(\d+):(\d{2}):(\d{2}(?:\.\d+)?)$/.exec(value);
  if (!match) return null;
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
}

function joinDefined(parts: Array<string | number | null | undefined>, separator: string): string | null {
  const defined = parts.filter((part) => part !== null && part !== undefined && part !== '');
  return defined.length ? defined.join(separator) : null;
}

const FFMPEG_PATH_SOURCE_LABELS: Record<DiagnosticsSnapshot['exportTarget']['ffmpegPathSource'], string> = {
  preference: 'saved in preferences',
  discovered: 'found automatically',
  none: 'not set',
};

/** Builds every Debug panel section from the backend snapshot plus live sidebar state. */
function buildDebugSections(props: DebugPanelProps, diagnostics: DiagnosticsSnapshot | null): DebugSection[] {
  const start = parseTrimTime(props.startTime);
  const end = parseTrimTime(props.endTime);
  const clipLength = start !== null && end !== null && end > start ? formatSeconds(end - start) : null;

  const sections: DebugSection[] = [];

  if (diagnostics) {
    const { exportTarget } = diagnostics;
    sections.push({
      title: 'Export',
      rows: [
        exportTarget.problems.length
          ? { label: 'Status', value: exportTarget.problems.join('\n'), tone: 'invalid' }
          : { label: 'Status', value: 'Ready to export', tone: 'valid' },
        { label: 'Output', value: exportTarget.outputPath ?? 'Choose an output folder (online input)', isPath: true },
        {
          label: 'FFmpeg',
          value: exportTarget.ffmpegPath
            ? `${exportTarget.ffmpegPath} (${FFMPEG_PATH_SOURCE_LABELS[exportTarget.ffmpegPathSource]})`
            : FFMPEG_PATH_SOURCE_LABELS.none,
          isPath: true,
        },
        { label: 'Clip', value: clipLength ? `${props.startTime} to ${props.endTime} (${clipLength})` : null },
        { label: 'Crop', value: props.useCrop ? props.cropString || 'On, no area selected' : 'Off' },
        {
          label: 'Subtitles',
          value: props.burnSubtitles
            ? props.subtitleTrack
              ? `Burn ${props.subtitleTrack.label}`
              : 'Burn, no track selected'
            : props.subtitleTrack
              ? `Not burned (${props.subtitleTrack.label})`
              : 'Off',
        },
      ],
    });

    const { input } = diagnostics;
    sections.push({
      title: 'Source',
      rows: [
        { label: 'Input', value: input.url || null, isPath: true },
        { label: 'Location', value: input.url ? (input.isNetwork ? 'Online stream' : 'Local file') : null },
        { label: 'Container', value: input.container },
        { label: 'Size', value: formatBytes(input.fileSizeBytes) },
        { label: 'Duration', value: formatSeconds(input.durationSeconds) },
      ],
    });

    const { video } = diagnostics;
    if (video) {
      sections.push({
        title: 'Video',
        rows: [
          { label: 'Resolution', value: `${video.width}x${video.height}` },
          { label: 'Codec', value: video.codec ?? null },
          {
            label: 'Pixels',
            value: joinDefined([video.pixelFormat, video.bitDepth ? `${video.bitDepth}-bit` : null], ', '),
          },
          {
            label: 'Colour',
            value: joinDefined([video.colorSpace, video.primaries, video.gamma, video.colorLevels], ' / '),
          },
          {
            label: 'HDR',
            value: video.isHDR
              ? joinDefined([video.hdr ?? 'Yes', video.sigPeak !== null ? `peak ${video.sigPeak.toFixed(2)}` : null, 'tonemapped to SDR on export'], ', ')
              : 'No',
          },
          { label: 'Frame rate', value: video.fps ? `${video.fps} fps` : null },
          { label: 'Bitrate', value: formatBitrate(video.bitrate) },
          { label: 'Rotation', value: video.rotation ? `${video.rotation}°` : null },
          { label: 'Decoder', value: video.hwdec ? `Hardware (${video.hwdec})` : 'Software' },
        ],
      });
    }

    const { audio } = diagnostics;
    sections.push({
      title: 'Audio',
      rows: audio
        ? [
            { label: 'Codec', value: audio.codec },
            { label: 'Channels', value: audio.channels },
            { label: 'Sample rate', value: audio.sampleRateHz ? `${audio.sampleRateHz} Hz` : null },
            { label: 'Tracks', value: String(audio.trackCount) },
          ]
        : [{ label: 'Tracks', value: 'None' }],
    });
  }

  const { videoFrame } = props;
  sections.push({
    title: 'Window',
    rows: [
      { label: 'Frame', value: videoFrame ? `${videoFrame.width}x${videoFrame.height} at ${videoFrame.x}, ${videoFrame.y}` : null },
      { label: 'Scale', value: `${props.videoScale.toFixed(3)} video px per point` },
      { label: 'Offset', value: `${props.videoOffset.x.toFixed(1)}, ${props.videoOffset.y.toFixed(1)}` },
    ],
  });

  if (diagnostics) {
    const { versions } = diagnostics;
    sections.push({
      title: 'Versions',
      rows: [
        { label: 'pureIINA', value: versions.plugin },
        { label: 'IINA', value: `${versions.iina} (build ${versions.iinaBuild})` },
        { label: 'mpv', value: versions.mpv },
        { label: 'mpv FFmpeg', value: versions.mpvFFmpeg },
      ],
    });
  }

  return sections;
}

/** Asks the backend for a fresh `diagnostics` snapshot. */
function requestDiagnostics(): void {
  postToBackend('request-diagnostics', {});
}

/** Plain-text version of the Debug panel for pasting into bug reports. */
function formatDebugSectionsAsText(sections: DebugSection[]): string {
  return sections
    .map((section) =>
      [section.title, ...section.rows.map((row) => `  ${row.label}: ${(row.value ?? EMPTY_VALUE).replace(/\n/g, '; ')}`)].join('\n'),
    )
    .join('\n\n');
}

/**
 * Collapsible Debug panel at the bottom of the sidebar (collapsed by default). While open it
 * asks the backend for a `diagnostics` snapshot and re-asks whenever `refreshKey` changes.
 */
export const DebugPanel = memo(function DebugPanel(props: DebugPanelProps) {
  const [isCollapsed, setIsCollapsed] = useState(true);
  const [diagnostics, setDiagnostics] = useState<DiagnosticsSnapshot | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    onBackendMessage('diagnostics', (data: IPCDiagnosticsMessage) => setDiagnostics(data.diagnostics));
  }, []);

  // refreshKey isn't read here: changing it is the signal to re-request while open.
  useEffect(() => {
    if (!isCollapsed) requestDiagnostics();
  }, [isCollapsed, props.refreshKey]);

  const sections = isCollapsed ? [] : buildDebugSections(props, diagnostics);

  const handleCopy = () => {
    void copyTextToClipboard(formatDebugSectionsAsText(sections)).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <>
      <button
        type="button"
        className="section-toggle"
        aria-expanded={!isCollapsed}
        aria-controls="debug-panel-body"
        aria-label="Toggle debug information"
        title={isCollapsed ? 'Show debug information' : 'Hide debug information'}
        onClick={() => setIsCollapsed(!isCollapsed)}
      >
        <span>Debug</span>
        <svg
          className={`section-chevron ${isCollapsed ? '' : 'expanded'}`}
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {!isCollapsed && (
        <div id="debug-panel-body" className="debug-panel">
          <div className="debug-actions">
            <button type="button" className="debug-action-btn" onClick={requestDiagnostics} title="Read the player details again">
              Refresh
            </button>
            <button type="button" className="debug-action-btn" onClick={handleCopy} title="Copy all debug information as text">
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>
          {!diagnostics && <div className="debug-loading">Reading player details…</div>}
          {sections.map((section) => (
            <section key={section.title} className="debug-section" aria-label={section.title}>
              <h3 className="debug-section-title">{section.title}</h3>
              <dl className="debug-rows">
                {section.rows.map((row) => (
                  <React.Fragment key={row.label}>
                    <dt>{row.label}</dt>
                    <dd className={[row.isPath ? 'is-path' : '', row.tone ?? ''].join(' ').trim() || undefined}>
                      {row.value ?? EMPTY_VALUE}
                    </dd>
                  </React.Fragment>
                ))}
              </dl>
            </section>
          ))}
        </div>
      )}
    </>
  );
});
