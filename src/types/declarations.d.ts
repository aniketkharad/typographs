declare module 'fit-curve' {
  export type Point = [number, number];
  export type BezierCurve = [Point, Point, Point, Point];
  function fitCurve(points: Point[], maxError: number): BezierCurve[];
  export default fitCurve;
}

declare module 'imagetracerjs' {
  export interface TraceSegment {
    type: 'L' | 'Q';
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    x3?: number;
    y3?: number;
  }
  export interface TracePath {
    segments: TraceSegment[];
    boundingbox: [number, number, number, number];
    isholepath: boolean;
  }
  export interface TraceData {
    layers: TracePath[][];
    palette: Array<{ r: number; g: number; b: number; a: number }>;
    width: number;
    height: number;
  }
  export interface TraceOptions {
    ltres?: number;
    qtres?: number;
    pathomit?: number;
    rightangleenhance?: boolean;
    colorsampling?: number;
    numberofcolors?: number;
    mincolorratio?: number;
    colorquantcycles?: number;
    layering?: number;
    strokewidth?: number;
    linefilter?: boolean;
    scale?: number;
    roundcoords?: number;
    viewbox?: boolean;
    desc?: boolean;
    lcpr?: number;
    qcpr?: number;
    blurradius?: number;
    blurdelta?: number;
    pal?: Array<{ r: number; g: number; b: number; a: number }>;
  }
  const ImageTracer: {
    imagedataToTracedata(imgd: ImageData, options?: TraceOptions): TraceData;
    imagedataToSVG(imgd: ImageData, options?: TraceOptions): string;
    getsvgstring(tracedata: TraceData, options?: TraceOptions): string;
  };
  export default ImageTracer;
}
