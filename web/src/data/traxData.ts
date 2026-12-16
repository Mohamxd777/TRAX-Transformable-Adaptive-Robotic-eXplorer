export interface PrintPlate {
  id: number;
  title: string;
  filament: 'White PLA' | 'Blue PLA' | 'Yellow PLA';
  weight: string;
  description: string;
}

export interface PinMapping {
  peripheral: string;
  signal: string;
  espPin: string;
  bus: string;
}

export interface ServoChannel {
  corner: string;
  short: 'BL' | 'FL' | 'FR' | 'BR';
  yawCh: string;
  liftCh: string;
  wheelCh: string;
}

export interface BomItem {
  id: number;
  component: string;
  qty: string;
  role: string;
}

export interface GaitSpec {
  id: 'single' | 'walk' | 'ripple' | 'trot';
  name: string;
  offsets: [number, number, number, number]; // FR, BR, BL, FL
  swingFraction: number;
  summary: string;
}

export interface GalleryPhoto {
  src: string;
  title: string;
  caption: string;
  stance: 'Wide Stance' | 'Narrow Stance' | 'Profile' | 'End View';
}

export const TEAM_MEMBERS = [
  {
    name: 'Omar Hossam',
    id: '231006131',
    role: 'Embedded firmware and system integration',
  },
  {
    name: 'Mohamed Ahmed Ezzat ElSayed',
    id: '231014331',
    role: 'Browser dashboard, camera and communications',
  },
  {
    name: 'Julie Emad',
    id: '231004875',
    role: 'Hardware, wiring, calibration and bench testing',
  },
];

export const PROJECT_META = {
  title: 'TRAX — Transformable Adaptive Robotic eXplorer',
  section: 'CS2',
  course: 'Embedded Systems Course — Final Project Report',
  supervisor: 'Ehab EL Shely',
  submissionDate: '10/12/2026',
  repoUrl: 'https://github.com/Mohamxd777/TRAX',
  mechanicalRef: 'CyberCrawler by TeraE (MakerWorld model 2849903, profile 3178494)',
};

export const PRINT_PLATES: PrintPlate[] = [
  {
    id: 1,
    title: 'Lower chassis / base',
    filament: 'White PLA',
    weight: '36 g',
    description: 'Central mounting base with four corner interfaces and camera bracket clearance.',
  },
  {
    id: 2,
    title: 'Wheel and enclosure parts',
    filament: 'White PLA',
    weight: '32 g',
    description: 'Wheel rims, hubs, and compact body/mounting hardware.',
  },
  {
    id: 3,
    title: 'Body cover',
    filament: 'Blue PLA',
    weight: '14 g',
    description: 'Protective upper shell for the reference electronics layout.',
  },
  {
    id: 4,
    title: 'Servo support frames',
    filament: 'Blue PLA',
    weight: '30 g',
    description: 'Mirrored structural frames and small servo mounting plates.',
  },
  {
    id: 5,
    title: 'Wheel-leg frames',
    filament: 'Blue PLA',
    weight: '40 g',
    description: 'Four mirrored upright crab-leg structures carrying the wheel assemblies.',
  },
  {
    id: 6,
    title: 'Upper main frame',
    filament: 'Yellow PLA',
    weight: 'Chassis core',
    description: 'Central yellow frame with four raised joint mounting positions.',
  },
  {
    id: 7,
    title: 'Linkages and joint pieces',
    filament: 'Yellow PLA',
    weight: 'Articulation kit',
    description: 'Link arms, joint brackets, wheel caps, and circular fittings.',
  },
];

export const GAIT_SPECS: GaitSpec[] = [
  {
    id: 'single',
    name: 'Single',
    offsets: [0, 0.25, 0.5, 0.75],
    swingFraction: 0.25,
    summary: 'One leg lifts at a time for maximum three-point ground stability.',
  },
  {
    id: 'walk',
    name: 'Walk',
    offsets: [0, 0.25, 0.5, 0.75],
    swingFraction: 0.25,
    summary: 'Smooth sequential wave stride with MPU6050 yaw-drift compensation.',
  },
  {
    id: 'ripple',
    name: 'Ripple',
    offsets: [0, 0.75, 0.5, 0.25],
    swingFraction: 0.25,
    summary: 'Reverse-ordered ripple sequence tuned for uneven indoor surfaces.',
  },
  {
    id: 'trot',
    name: 'Trot',
    offsets: [0, 0.5, 0, 0.5],
    swingFraction: 0.5,
    summary: 'Diagonal leg pairs swing together for faster crab-leg traversal.',
  },
];

export const PIN_MAPPINGS: PinMapping[] = [
  { peripheral: 'PCA9685 PWM Driver', signal: 'SDA / SCL', espPin: 'GPIO13 / GPIO14', bus: 'I²C0 · 100 kHz · 0x40' },
  { peripheral: 'MPU6050 6-Axis IMU', signal: 'SDA / SCL', espPin: 'GPIO13 / GPIO14', bus: 'I²C0 · 0x68 / 0x69' },
  { peripheral: 'Front IR Obstacle', signal: 'Digital OUT (active LOW)', espPin: 'GPIO15', bus: 'GPIO Input' },
  { peripheral: 'Left IR Obstacle', signal: 'Digital OUT (active LOW)', espPin: 'GPIO3', bus: 'UART0 RX released' },
  { peripheral: 'Right IR Obstacle', signal: 'Digital OUT (active LOW)', espPin: 'GPIO2', bus: 'GPIO Input' },
  { peripheral: 'OV2640 Camera SCCB', signal: 'SIOD / SIOC', espPin: 'GPIO26 / GPIO27', bus: 'I²C1 (Camera)' },
  { peripheral: 'Camera Data & Sync', signal: 'D0–D7, XCLK, PCLK, VSYNC, HREF, PWDN', espPin: '5,18,19,21,36,39,34,35; 0,22,25,23,32', bus: 'Parallel DVP' },
  { peripheral: '12 Servo Actuators', signal: '50 Hz 12-bit PWM', espPin: 'PCA9685 CH0–CH11', bus: 'Switched 5V Servo Rail' },
];

export const SERVO_CHANNELS: ServoChannel[] = [
  { corner: 'Back Left', short: 'BL', yawCh: 'CH0', liftCh: 'CH4', wheelCh: 'CH8' },
  { corner: 'Front Left', short: 'FL', yawCh: 'CH1', liftCh: 'CH5', wheelCh: 'CH9' },
  { corner: 'Front Right', short: 'FR', yawCh: 'CH2', liftCh: 'CH6', wheelCh: 'CH10' },
  { corner: 'Back Right', short: 'BR', yawCh: 'CH3', liftCh: 'CH7', wheelCh: 'CH11' },
];

export const BOM_ITEMS: BomItem[] = [
  { id: 1, component: 'AI Thinker ESP32-CAM', qty: '1', role: 'Main MCU, camera capture, Wi-Fi, safety and motion logic.' },
  { id: 2, component: 'Camera module (ESP32-CAM)', qty: '1', role: 'Live imagery and markerless landmark recognition.' },
  { id: 3, component: 'PCA9685 16-channel PWM driver', qty: '1', role: 'I²C-controlled 50 Hz servo pulses; 12 channels active.' },
  { id: 4, component: 'MPU6050 six-axis IMU', qty: '1', role: 'Acceleration and angular rate for relative heading correction.' },
  { id: 5, component: 'Positional micro servos', qty: '8', role: 'Four yaw (20°–160°) and four lift (30°–150°) articulated joints.' },
  { id: 6, component: 'Continuous-rotation micro servos', qty: '4', role: 'Four independently calibrated driven wheels.' },
  { id: 7, component: 'Digital reflective IR obstacle modules', qty: '3', role: 'Front, left, and right active-LOW proximity detection.' },
  { id: 8, component: '18650 Li-ion cells', qty: '2', role: 'Portable 2S power pack (7.4 V nominal / 8.4 V full).' },
  { id: 9, component: 'Battery holder & LM2596 buck regulator', qty: 'As fitted', role: 'Cell mounting and 5 V DC-DC regulation for logic and actuators.' },
  { id: 10, component: 'Physical actuator-power cutoff', qty: '1', role: 'Independent hardware switch interrupting servo V+ rail.' },
  { id: 11, component: '3D-printed PLA chassis & wheel-legs', qty: 'Set (7 plates)', role: 'Blue/yellow articulated crab-leg frames, linkages, and hubs.' },
  { id: 12, component: 'Servo leads, harness & fasteners', qty: 'Set', role: 'Common-ground electrical and mechanical interconnection.' },
];

export const VERIFICATION_EVIDENCE = [
  { requirement: 'Front / Left / Right IR sensors', status: 'PASS', detail: '15/15 successful isolated detections per sensor (45/45 total).' },
  { requirement: 'IR lane-assist steering', status: 'PASS', detail: 'Expected +8° / −8° signed telemetry verified + physical angle measurements.' },
  { requirement: 'Stopping distance & obstacle pause', status: 'PASS', detail: 'Front LOW or both sides LOW pauses wheel motion; physical test complete.' },
  { requirement: 'Camera latency & reliability', status: 'PASS', detail: 'Port 81 JPEG snapshot & framed burst reliability verified.' },
  { requirement: 'Rear-right reverse wheel / pivots', status: 'RESOLVED', detail: 'Rear-right reverse behavior corrected through NVS wheel calibration.' },
  { requirement: 'Hardware emergency cutoff', status: 'IMPLEMENTED', detail: 'Independent actuator-power switch interrupts servo V+ rail.' },
  { requirement: 'Markerless vision & autonomy', status: 'PARTIAL', detail: 'Natural environmental landmark recognition active; full autonomy in progress.' },
];

export const REGRESSION_SUITES = [
  { suite: 'test_dashboard.cjs', result: 'PASS', coverage: 'Direction commands, Car-pose WebSocket, neutral recovery' },
  { suite: 'test_camera.cjs', result: 'PASS', coverage: 'Historical marker pipeline and camera stream handling' },
  { suite: 'test_calibration_page.cjs', result: 'PASS', coverage: 'Exclusive calibration gates, readback, and NVS persistence' },
  { suite: 'test-gateway.mjs', result: 'PASS', coverage: 'scrypt auth, Secure/HttpOnly cookies, origin validation, proxy' },
  { suite: 'test_safety.py', result: 'PASS', coverage: '600 ms command lease, 10 ms FreeRTOS motorSafety watchdog' },
  { suite: 'test_network.py', result: 'PASS', coverage: 'Async Wi-Fi startup, service binding, and reconnect' },
];

export const GALLERY_PHOTOS: GalleryPhoto[] = [
  {
    src: './media/gallery/01-three-quarter-powered.jpg',
    title: 'Three-Quarter Powered Assembly',
    caption: 'Blue and yellow articulated wheel-leg frames with 2S 18650 pack and front ESP32-CAM.',
    stance: 'Wide Stance',
  },
  {
    src: './media/gallery/02-powered-wide-stance.jpg',
    title: 'Wide Crawl Stance',
    caption: 'Four mirrored crab-leg assemblies extended for stability and posture clearance.',
    stance: 'Wide Stance',
  },
  {
    src: './media/gallery/03-side-profile.jpg',
    title: 'Side Mechanical Profile',
    caption: 'Yellow upper frame, linkage bars, and outward-facing continuous-rotation wheel servos.',
    stance: 'Profile',
  },
  {
    src: './media/gallery/04-overhead-wide-stance.jpg',
    title: 'Overhead Wide Geometry',
    caption: 'Top-down view of the 8 positional joints and central battery/cutoff layout.',
    stance: 'Wide Stance',
  },
  {
    src: './media/gallery/05-overhead-narrow-stance.jpg',
    title: 'Overhead Compact Car Stance',
    caption: 'Transformed compact rolling geometry for narrow corridors and smooth floors.',
    stance: 'Narrow Stance',
  },
  {
    src: './media/gallery/06-end-view.jpg',
    title: 'Front Camera & IR Bracket',
    caption: 'White PLA front bracket housing the ESP32-CAM and unobstructed lens line of sight.',
    stance: 'End View',
  },
];

export const FIRMWARE_MODULES = [
  { file: 'TRAX_HTTP_Starter.ino', role: 'Boot sequence, Wi-Fi binding, arming leases, IR sensors, mode transitions, and 10 ms motorSafety task.' },
  { file: 'CrawlGait.h / CrawlHeading.h', role: 'Cosine lift/yaw trajectory generator and MPU6050 proportional-integral-rate heading correction.' },
  { file: 'Calibration.h / WheelCalibration.h', role: 'Joint angle limits (20°–160° yaw, 30°–150° lift) and NVS-persisted wheel neutral/direction profiles.' },
  { file: 'CalibrationRoutes.h / CalibrationPage.h', role: 'Exclusive calibration session, PCA9685 register readback, and Servo Setup web workbench.' },
  { file: 'CameraFeed.h / CameraPage.h', role: 'Port 81 JPEG snapshot and framed burst camera service with conflict-aware abort handling.' },
  { file: 'Dashboard.h / CarPoseLink.h', role: 'Embedded browser operator console and Port 82 WebSocket Car-pose keepalive.' },
];
