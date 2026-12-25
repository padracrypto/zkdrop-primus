'use client';
import { useEffect, useState, type DragEvent } from 'react';
import { prepareArt } from '@/lib/artClient';

/** Square dropzone with live preview. Reports the processed image, or null. */
export default function ArtPicker({ onChange, disabled }: { onChange: (image: Blob | null) => void; disabled?: boolean }) {
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  const [over, setOver] = useState(false);

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  async function accept(file: File | undefined) {
    if (!file || disabled) return;
    setError('');
    try {
      const image = await prepareArt(file);
      setPreview(URL.createObjectURL(image));
      onChange(image);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const drag = (e: DragEvent, active: boolean) => {
    e.preventDefault();
    setOver(active && !disabled);
  };

  return (
    <div>
      <label
        className={`dropzone ${over ? 'over' : ''} ${preview ? 'filled' : ''}`}
        onDragOver={(e) => drag(e, true)}
        onDragLeave={(e) => drag(e, false)}
        onDrop={(e) => {
          drag(e, false);
          accept(e.dataTransfer.files[0]);
        }}
      >
        <input
          type="file"
          className="sr-only"
          accept="image/png,image/jpeg,image/webp"
          disabled={disabled}
          onChange={(e) => {
            accept(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        {preview ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="Artwork preview" />
            <span className="dropzone-change">Replace image</span>
          </>
        ) : (
          <span className="dropzone-hint">
            <strong>Drop artwork here</strong>
            <span>or click to choose a file</span>
            <small>PNG, JPEG or WebP · at least 256px · cropped to a square</small>
          </span>
        )}
      </label>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
