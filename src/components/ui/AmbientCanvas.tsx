import React from 'react';
import {
  AmbientMeshBackground,
  type AmbientMeshBackgroundProps,
  type AmbientMeshVariant,
} from './AmbientMeshBackground';

export type AmbientCanvasVariant = AmbientMeshVariant;
export type AmbientCanvasProps = AmbientMeshBackgroundProps;

export const AmbientCanvas: React.FC<AmbientCanvasProps> = props => (
  <AmbientMeshBackground {...props} />
);

export default AmbientCanvas;
