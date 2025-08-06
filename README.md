# Tesla Video Viewer

A modern web application for viewing Tesla dashcam recordings with synchronized multi-camera playback.

## Features

- **Multi-Camera Display**: View all four Tesla cameras simultaneously (front, back, left, right)
- **Camera Selection**: Choose which cameras to display - view any combination
- **Synchronized Playback**: All videos play in perfect sync
- **Timestamp Controls**: Jump to specific times or use the progress bar
- **Modern UI**: Clean, responsive interface with dark theme
- **File Detection**: Automatically groups video files by timestamp
- **Drag & Drop**: Easy file selection with drag and drop support

## Supported File Format

The application expects Tesla video files with the following naming convention:

```
YYYY-MM-DD_HH-MM-SS-{camera_type}.mp4
```

### Example Files:
- `2025-04-15_14-17-17-front.mp4`
- `2025-04-15_14-17-17-back.mp4`
- `2025-04-15_14-17-17-left_repeater.mp4`
- `2025-04-15_14-17-17-right_repeater.mp4`

### Supported Camera Types:
- `front` - Front camera
- `back` - Back camera  
- `left_repeater` - Left side camera
- `right_repeater` - Right side camera

## Installation & Setup

1. **Install Dependencies**:
   ```bash
   npm install
   ```

2. **Start Development Server**:
   ```bash
   npm run dev
   ```

3. **Open Browser**:
   The application will automatically open at `http://localhost:3000`

## How to Use

1. **Load Video Files**:
   - Click the file selection area or drag and drop Tesla video files
   - Select multiple files from the same timestamp
   - The app will automatically group them by timestamp

2. **Camera Controls**:
   - Use the camera selection buttons to show/hide specific cameras
   - All cameras are visible by default
   - You can view any combination of cameras

3. **Playback Controls**:
   - **Play/Pause**: Control synchronized playback of all videos
   - **Progress Bar**: Click to jump to any position
   - **Time Input**: Enter specific time in seconds to jump to
   - **Skip Buttons**: Jump forward/backward 10 seconds
   - **Start/End**: Jump to beginning or end of videos

4. **Video Synchronization**:
   - All videos automatically stay synchronized
   - When you seek in one video, all others follow
   - Playback controls affect all visible cameras simultaneously

## Technical Details

- **Framework**: React 18 with Vite
- **Video Handling**: Native HTML5 video elements
- **Synchronization**: Custom time synchronization logic
- **File Processing**: Client-side file parsing and grouping
- **UI**: Modern CSS with responsive design

## Browser Compatibility

- Chrome/Chromium (recommended)
- Firefox
- Safari
- Edge

## Development

### Project Structure:
```
tesla-viewer/
├── src/
│   ├── components/
│   │   ├── CameraView.jsx      # Individual camera display
│   │   ├── FileInput.jsx       # File selection component
│   │   └── VideoControls.jsx   # Playback controls
│   ├── App.jsx                 # Main application component
│   ├── main.jsx               # React entry point
│   └── index.css              # Global styles
├── index.html                 # HTML entry point
├── package.json              # Dependencies and scripts
├── vite.config.js           # Vite configuration
└── README.md                # This file
```

### Available Scripts:
- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run preview` - Preview production build

## Troubleshooting

### Videos Not Loading:
- Ensure files follow the correct naming convention
- Check that files are valid MP4 format
- Make sure all files from the same timestamp are selected

### Synchronization Issues:
- Try refreshing the page
- Ensure all videos have the same duration
- Check browser console for errors

### Performance Issues:
- Close other browser tabs
- Reduce the number of visible cameras
- Use a modern browser with hardware acceleration

## License

This project is open source and available under the MIT License. 