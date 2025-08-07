import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react'
import CameraView from './components/CameraView'
import VideoControls from './components/VideoControls'
import FileInput from './components/FileInput'
import FolderInput from './components/FolderInput'
import ContinuousPlayer from './components/ContinuousPlayer'

function App() {
  const [videos, setVideos] = useState({})
  const [videoGroups, setVideoGroups] = useState([])
  const [selectedCameras, setSelectedCameras] = useState(['front', 'back', 'left_repeater', 'right_repeater'])
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [isLoading, setIsLoading] = useState(false)
  const [videosLoaded, setVideosLoaded] = useState(0)
  const [mode, setMode] = useState('continuous') // 'file' or 'continuous'
  const videoRefs = useRef({})
  const syncTimeoutRef = useRef(null)
  const lastTimeUpdateRef = useRef(0)
  const masterVideoRef = useRef(null)
  const endedVideosRef = useRef(new Set())

  // Camera configuration
  const cameras = useMemo(() => ({
    front: { name: 'Front Camera', color: '#00d4ff' },
    back: { name: 'Back Camera', color: '#ff6b6b' },
    left_repeater: { name: 'Left Camera', color: '#4ecdc4' },
    right_repeater: { name: 'Right Camera', color: '#45b7d1' }
  }), [])

  // Handle file selection (single group mode)
  const handleFilesSelected = useCallback((files) => {
    setIsLoading(true)
    setVideosLoaded(0) // Reset loaded count
    
    const newVideos = {}
    const fileArray = Array.from(files)
    
    // Group files by timestamp
    const fileGroups = {}
    
    fileArray.forEach(file => {
      const fileName = file.name
      const match = fileName.match(/(\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2})-([^.]+)\.mp4/)
      
      if (match) {
        const timestamp = match[1]
        const cameraType = match[2]
        
        if (!fileGroups[timestamp]) {
          fileGroups[timestamp] = {}
        }
        
        fileGroups[timestamp][cameraType] = file
      }
    })

    // Use the first timestamp group found
    const firstTimestamp = Object.keys(fileGroups)[0]
    if (firstTimestamp) {
      const group = fileGroups[firstTimestamp]
      
      Object.keys(cameras).forEach(cameraType => {
        if (group[cameraType]) {
          newVideos[cameraType] = {
            file: group[cameraType],
            url: URL.createObjectURL(group[cameraType]),
            timestamp: firstTimestamp
          }
        }
      })
    }
    
    // Test if blob URLs are valid
    Object.entries(newVideos).forEach(([cameraType, video]) => {
      fetch(video.url)
        .then(response => {
          return response.blob()
        })
        .then(blob => {
          // Handle success silently
        })
        .catch(err => {
          // Handle error silently
        })
    })
    
    setVideos(newVideos)
    setMode('file')
    setIsLoading(false)
  }, [cameras])

  // Handle folder selection (continuous mode)
  const handleVideosOrganized = useCallback((groups) => {
    setVideoGroups(groups)
    setMode('continuous')
    setIsLoading(false)
  }, [])

  // Synchronize all videos
  const syncVideos = useCallback((time) => {
    Object.values(videoRefs.current).forEach(videoRef => {
      if (videoRef) {
        videoRef.currentTime = time
      }
    })
  }, [])

  // Handle play/pause
  const handlePlayPause = useCallback(() => {
    // Get all video elements directly from DOM since refs might not be working
    const videoElements = document.querySelectorAll('video')
    
    if (isPlaying) {
      videoElements.forEach((video, index) => {
        video.pause()
      })
      setIsPlaying(false)
    } else {
      if (videoElements.length > 0) {
        // Clear ended videos set when starting playback
        endedVideosRef.current.clear()
        
        // Use the stored current time or get from first video
        const targetTime = currentTime > 0 ? currentTime : (videoElements[0].currentTime || 0)
        
        // Set all videos to the same time first
        videoElements.forEach((video, index) => {
          if (Math.abs(video.currentTime - targetTime) > 0.1) {
            video.currentTime = targetTime
          }
        })
        
        // Try to play all videos simultaneously
        const playPromises = Array.from(videoElements).map((video, index) => {
          return video.play()
            .then(() => {
              // Set the first successfully playing video as master
              if (!masterVideoRef.current) {
                masterVideoRef.current = video
              }
              return true
            })
            .catch(err => {
              return false
            })
        })
        
        // Wait for all play attempts to complete
        Promise.all(playPromises).then(results => {
          const successCount = results.filter(Boolean).length
          
          if (successCount > 0) {
            setIsPlaying(true)
          }
        })
      }
    }
  }, [isPlaying, currentTime])

  // Handle seek
  const handleSeek = useCallback((time) => {
    const clampedTime = Math.max(0, Math.min(time, duration))
    
    // Get all video elements directly from DOM
    const videoElements = document.querySelectorAll('video')
    videoElements.forEach((video, index) => {
      video.currentTime = clampedTime
    })
    setCurrentTime(clampedTime)
  }, [duration])

  // Handle video time update
  const handleTimeUpdate = useCallback((time) => {
    // Throttle time updates to prevent excessive processing
    const now = Date.now()
    if (now - lastTimeUpdateRef.current < 100) { // Only update every 100ms
      return
    }
    lastTimeUpdateRef.current = now
    
    // Only accept time updates from the master video or if no master is set
    const videoElements = document.querySelectorAll('video')
    const currentVideo = Array.from(videoElements).find(video => Math.abs(video.currentTime - time) < 0.01)
    
    if (masterVideoRef.current && currentVideo !== masterVideoRef.current) {
      return
    }
    
    // Only update if the time is reasonable (not stuck at very low values)
    if (time < 0.01 && currentTime > 0.1) {
      return
    }
    
    setCurrentTime(time)
    
    // Sync other videos to maintain synchronization (less frequently)
    if (syncTimeoutRef.current) {
      clearTimeout(syncTimeoutRef.current)
    }
    
    syncTimeoutRef.current = setTimeout(() => {
      // Use the master video's time for synchronization
      const syncTime = masterVideoRef.current ? masterVideoRef.current.currentTime : time
      
      if (syncTime > 0.01) {
        videoElements.forEach((video, index) => {
          if (video !== masterVideoRef.current && Math.abs(video.currentTime - syncTime) > 0.2) {
            video.currentTime = syncTime
          }
        })
      }
    }, 200) // Increased interval to reduce frequency
  }, [currentTime])

  // Handle video loaded metadata
  const handleLoadedMetadata = useCallback((duration) => {
    setDuration(duration)
    setVideosLoaded(prev => prev + 1)
  }, [])

  // Handle video ended
  const handleVideoEnded = useCallback((videoElement) => {
    endedVideosRef.current.add(videoElement)
    
    // Check if all videos have ended
    const videoElements = document.querySelectorAll('video')
    if (endedVideosRef.current.size === videoElements.length) {
      setIsPlaying(false)
      endedVideosRef.current.clear()
      masterVideoRef.current = null
    }
  }, [])

  // Toggle camera visibility
  const toggleCamera = useCallback((cameraType) => {
    setSelectedCameras(prev => 
      prev.includes(cameraType) 
        ? prev.filter(c => c !== cameraType)
        : [...prev, cameraType]
    )
  }, [])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      Object.values(videos).forEach(video => {
        if (video.url) {
          URL.revokeObjectURL(video.url)
        }
      })
      if (syncTimeoutRef.current) {
        clearTimeout(syncTimeoutRef.current)
      }
    }
  }, [videos])

  const hasVideos = Object.keys(videos).length > 0
  const hasVideoGroups = videoGroups.length > 0

  // Handle back to file selection
  const handleBackToFileInput = useCallback(() => {
    setMode('continuous')
    setVideos({})
    setVideoGroups([])
    setCurrentTime(0)
    setDuration(0)
    setIsPlaying(false)
    // Clean up blob URLs
    Object.values(videos).forEach(video => {
      if (video.url) {
        URL.revokeObjectURL(video.url)
      }
    })
  }, [videos])

  // Render continuous player mode
  if (mode === 'continuous' && hasVideoGroups) {
    return (
      <ContinuousPlayer 
        videoGroups={videoGroups}
        onBackToFileInput={handleBackToFileInput}
      />
    )
  }

  return (
    <div className="container">
      <div className="header">
        <h1>Tesla Video Viewer</h1>
        <p>Multi-camera synchronized playback for Tesla dashcam recordings - Select a folder for continuous playback</p>
      </div>

      <div className="input-section">
        <div className="input-tabs">
          <button 
            className={`tab-button ${mode === 'continuous' ? 'active' : ''}`}
            onClick={() => setMode('continuous')}
          >
            Select a Folder
          </button>
          <button 
            className={`tab-button ${mode === 'file' ? 'active' : ''}`}
            onClick={() => setMode('file')}
          >
            Select Individual Files
          </button>
        </div>

        {mode === 'file' && (
          <div className="file-input-section">
            <FileInput onFilesSelected={handleFilesSelected} />
          </div>
        )}

        {mode === 'continuous' && (
          <div className="folder-input-section">
            <FolderInput onVideosOrganized={handleVideosOrganized} />
          </div>
        )}
      </div>

      {isLoading && (
        <div className="loading">
          Loading video files...
        </div>
      )}

      {mode === 'file' && !hasVideos && !isLoading && (
        <div className="no-files">
          <h3>No video files loaded</h3>
          <p>
            Select individual Tesla video files with the naming format:<br />
            <code>YYYY-MM-DD_HH-MM-SS-{'{camera_type}'}.mp4</code><br />
            Supported cameras: front, back, left_repeater, right_repeater
          </p>
        </div>
      )}

      {mode === 'continuous' && !hasVideoGroups && !isLoading && (
        <div className="no-files">
          <h3>No video groups loaded</h3>
          <p>
            Select a folder containing Tesla video files with the naming format:<br />
            <code>YYYY-MM-DD_HH-MM-SS-{'{camera_type}'}.mp4</code><br />
            The app will scan all subfolders and organize videos by timestamp for folder playback.
          </p>
        </div>
      )}

      {mode === 'file' && hasVideos && (
        <>
          <div className="camera-grid">
            {Object.keys(cameras).map(cameraType => (
              <CameraView
                key={cameraType}
                cameraType={cameraType}
                camera={cameras[cameraType]}
                video={videos[cameraType]}
                isVisible={selectedCameras.includes(cameraType)}
                onToggle={() => toggleCamera(cameraType)}
                currentTime={currentTime}
                videoRef={(ref) => {
                  if (ref && ref !== videoRefs.current[cameraType]) {
                    videoRefs.current[cameraType] = ref
                  }
                }}
                onTimeUpdate={handleTimeUpdate}
                onLoadedMetadata={handleLoadedMetadata}
                onVideoEnded={handleVideoEnded}
              />
            ))}
          </div>

          <div className="controls-section">
            <VideoControls
              isPlaying={isPlaying}
              currentTime={currentTime}
              duration={duration}
              onPlayPause={handlePlayPause}
              onSeek={handleSeek}
              selectedCameras={selectedCameras}
              cameras={cameras}
              onToggleCamera={toggleCamera}
            />
          </div>
        </>
      )}
    </div>
  )
}

export default App 