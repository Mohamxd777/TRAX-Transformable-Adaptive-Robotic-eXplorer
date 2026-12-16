# TRAX Web Dashboard (`web/`)

Interactive React + TypeScript + Vite dashboard for **TRAX — Transformable Adaptive Robotic eXplorer**, deployed via GitHub Pages at:

**https://mohamxd777.github.io/TRAX-Transformable-Adaptive-Robotic-eXplorer/**

## Features

- **Blue & Yellow Mechanical Crab-Leg Aesthetic**: Matched to the physical 3D-printed TRAX prototype (`#1450E8` Cobalt Blue PLA, `#F5C400` Safety Yellow PLA, White PLA base, and 2S 18650 pack).
- **Overview & Prototype Gallery**: 7-plate fabrication breakdown, Car/Crawl/Wheels locomotion overview, crawl gait phase offsets, and real hardware photography.
- **Demo Controls & Live Controls UI Editor**: Simulated Operator Console + Servo Setup workbench driving an animated crab-leg robot SVG, with live module toggling/reordering, Desktop vs. Smartphone touch preview, parameter limits, and JSON config export.
- **Vision Detection Lab**: In-browser TensorFlow.js (`@tensorflow-models/coco-ssd`) object bounding boxes and room classification running on `TRAX-19a2224e-corridor-scan.mp4`.
- **Hardware & Verification**: Interactive PCA9685 `CH0–CH11` actuator locator, ESP32-CAM pinout, BOM, and verification evidence.

## Local Development

```bash
cd web
npm install
npm run dev
```

## Production Build

```bash
cd web
npm run build
```

Built automatically on pushes to `main` by `.github/workflows/deploy-pages.yml`.
