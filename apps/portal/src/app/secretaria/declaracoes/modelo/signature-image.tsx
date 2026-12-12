import { useEffect, useRef, useState } from 'react';
import {
  declarationPage,
  defaultSignaturePlacement,
  signatureImageGeometry,
  type ModelBox,
  type SignaturePlacement,
} from '@/lib/declaration-model-layout';
import styles from './model-editor.module.css';

export default function SignatureImage({
  label,
  image,
  block,
  placement,
  disabled,
  onSelect,
  onMove,
}: {
  label: string;
  image: File | string | null;
  block: ModelBox;
  placement?: SignaturePlacement;
  disabled: boolean;
  onSelect: () => void;
  onMove: (placement: SignaturePlacement) => void;
}) {
  const [loaded, setLoaded] = useState<{
    image: File | string;
    url: string;
    width: number;
    height: number;
  }>();
  const drag = useRef<{
    x: number;
    y: number;
    left: number;
    top: number;
  } | null>(null);

  useEffect(() => {
    if (!image) return;
    const local = typeof image !== 'string';
    const url = local
      ? URL.createObjectURL(image)
      : `data:image/png;base64,${image}`;
    const picture = new Image();
    picture.onload = () =>
      setLoaded({
        image,
        url,
        width: picture.naturalWidth,
        height: picture.naturalHeight,
      });
    picture.src = url;
    return () => {
      picture.onload = null;
      if (local) URL.revokeObjectURL(url);
    };
  }, [image]);

  if (!loaded || loaded.image !== image) return null;
  const geometry = signatureImageGeometry(block, loaded, placement);
  const { horizontalTravel, verticalTravel } = geometry;
  const clampPercent = (value: number) =>
    Math.max(0, Math.min(100, Math.round(value)));

  return (
    <button
      className={styles.signatureImage}
      type="button"
      aria-label={`Mover ${label.toLocaleLowerCase('pt-BR')}`}
      disabled={disabled}
      style={{
        backgroundImage: `url("${loaded.url}")`,
        left: `${(geometry.x / declarationPage.width) * 100}%`,
        top: `${(geometry.y / declarationPage.height) * 100}%`,
        width: `${(geometry.width / declarationPage.width) * 100}%`,
        height: `${(geometry.height / declarationPage.height) * 100}%`,
      }}
      onClick={onSelect}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        onSelect();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = {
          x: event.clientX,
          y: event.clientY,
          left: horizontalTravel
            ? ((geometry.x - block[0] - 8) / horizontalTravel) * 100
            : 50,
          top: verticalTravel
            ? ((geometry.y - block[1]) / verticalTravel) * 100
            : 0,
        };
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        const sheet =
          event.currentTarget.parentElement?.getBoundingClientRect();
        if (!start || !sheet?.width || !sheet.height) return;
        const dx =
          ((event.clientX - start.x) * declarationPage.width) / sheet.width;
        const dy =
          ((event.clientY - start.y) * declarationPage.height) / sheet.height;
        if (Math.abs(dx) + Math.abs(dy) < 1) return;
        onMove({
          height: (placement ?? defaultSignaturePlacement).height,
          left: clampPercent(
            start.left + (horizontalTravel ? (dx / horizontalTravel) * 100 : 0),
          ),
          top: clampPercent(
            start.top + (verticalTravel ? (dy / verticalTravel) * 100 : 0),
          ),
        });
      }}
      onLostPointerCapture={() => {
        drag.current = null;
      }}
    />
  );
}
