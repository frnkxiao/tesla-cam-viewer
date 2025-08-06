import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react'
import CameraView from './components/CameraView'
import VideoControls from './components/VideoControls'
import FileInput from './components/FileInput'

function App() {
  const [videos, setVideos] = useState({})
  const [selectedCameras, setSelectedCameras] = useState(['front', 'back', 'left_repeater', 'right_repeater'])
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [isLoading, setIsLoading] = useState(false)
  const [videosLoaded, setVideosLoaded] = useState(0)
  const videoRefs = useRef({})
  const syncTimeoutRef = useRef(null)
  const lastTimeUpdateRef = useRef(0)
  const masterVideoRef = useRef(null)

  // Camera configuration
  const cameras = useMemo(() => ({
    front: { name: 'Front Camera', color: '#00d4ff' },
    back: { name: 'Back Camera', color: '#ff6b6b' },
    left_repeater: { name: 'Left Camera', color: '#4ecdc4' },
    right_repeater: { name: 'Right Camera', color: '#45b7d1' }
  }), [])

  // Handle file selection
  const handleFilesSelected = useCallback((files) => {
    setIsLoading(true)
    setVideosLoaded(0) // Reset loaded count
    
    const newVideos = {}
    const fileArray = Array.from(files)
    
    console.log('Processing files:', fileArray.map(f => f.name))
    
    // Group files by timestamp
    const fileGroups = {}
    
    fileArray.forEach(file => {
      const fileName = file.name
      const match = fileName.match(/(\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2})-([^.]+)\.mp4/)
      
      if (match) {
        const timestamp = match[1]
        const cameraType = match[2]
        
        console.log('Matched file:', fileName, 'timestamp:', timestamp, 'camera:', cameraType)
        
        if (!fileGroups[timestamp]) {
          fileGroups[timestamp] = {}
        }
        
        fileGroups[timestamp][cameraType] = file
      } else {
        console.log('No match for file:', fileName)
      }
    })

    console.log('File groups:', fileGroups)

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
          console.log('Added video for camera:', cameraType)
        }
      })
    }

    console.log('Final videos object:', newVideos)
    
    // Test if blob URLs are valid
    Object.entries(newVideos).forEach(([cameraType, video]) => {
      console.log(`Testing blob URL for ${cameraType}:`, video.url)
      fetch(video.url)
        .then(response => {
          console.log(`Blob URL ${cameraType} response:`, response.status, response.statusText)
          return response.blob()
        })
        .then(blob => {
          console.log(`Blob ${cameraType} size:`, blob.size, 'type:', blob.type)
        })
        .catch(err => {
          console.log(`Blob URL ${cameraType} error:`, err)
        })
    })
    
    setVideos(newVideos)
    setIsLoading(false)
  }, [cameras])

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
    console.log('=== SYNCHRONIZED PLAY/PAUSE ===')
    console.log('Play/Pause clicked, isPlaying:', isPlaying)
    
    // Get all video elements directly from DOM since refs might not be working
    const videoElements = document.querySelectorAll('video')
    console.log('Found video elements:', videoElements.length)
    
    if (isPlaying) {
      console.log('Pausing all videos...')
      videoElements.forEach((video, index) => {
        console.log(`Pausing video ${index}:`, video.src)
        video.pause()
      })
      setIsPlaying(false)
    } else {
      console.log('Starting synchronized playback...')
      
      if (videoElements.length > 0) {
        // Use the stored current time or get from first video
        const targetTime = currentTime > 0 ? currentTime : (videoElements[0].currentTime || 0)
        console.log('Starting all videos from time:', targetTime)
        
        // Set all videos to the same time first
        videoElements.forEach((video, index) => {
          if (Math.abs(video.currentTime - targetTime) > 0.1) {
            video.currentTime = targetTime
            console.log(`Set video ${index} to time:`, targetTime)
          }
        })
        
        // Try to play all videos simultaneously
        const playPromises = Array.from(videoElements).map((video, index) => {
          console.log(`Attempting to play video ${index}:`, video.src)
          return video.play()
            .then(() => {
              console.log(`✅ Video ${index} started playing successfully`)
              // Set the first successfully playing video as master
              if (!masterVideoRef.current) {
                masterVideoRef.current = video
                console.log(`Set video ${index} as master for time tracking`)
              }
              return true
            })
            .catch(err => {
              console.log(`❌ Video ${index} failed to play:`, err.name, err.message)
              return false
            })
        })
        
        // Wait for all play attempts to complete
        Promise.all(playPromises).then(results => {
          const successCount = results.filter(Boolean).length
          console.log(`Playback result: ${successCount}/${videoElements.length} videos playing`)
          
          if (successCount > 0) {
            setIsPlaying(true)
            console.log('✅ Synchronized playback started!')
            
            // Check actual video states after a short delay
            setTimeout(() => {
              const actualPlayingCount = Array.from(videoElements).filter(video => !video.paused).length
              console.log(`Actual video states: ${actualPlayingCount}/${videoElements.length} videos are playing`)
            }, 500)
          } else {
            console.log('❌ No videos could be played')
          }
        })
      } else {
        console.log('No video elements found in DOM!')
      }
    }
  }, [isPlaying])

  // Handle seek
  const handleSeek = useCallback((time) => {
    const clampedTime = Math.max(0, Math.min(time, duration))
    console.log('Seeking all videos to time:', clampedTime)
    
    // Get all video elements directly from DOM
    const videoElements = document.querySelectorAll('video')
    videoElements.forEach((video, index) => {
      video.currentTime = clampedTime
      console.log(`Set video ${index} to time:`, clampedTime)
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
      console.log('Ignoring time update from non-master video:', time)
      return
    }
    
    // Only update if the time is reasonable (not stuck at very low values)
    if (time < 0.01 && currentTime > 0.1) {
      console.log('Ignoring suspicious time update:', time, 'current time:', currentTime)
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
            console.log(`Syncing video ${index} from ${video.currentTime} to ${syncTime}`)
            video.currentTime = syncTime
          }
        })
      }
    }, 200) // Increased interval to reduce frequency
  }, [currentTime])

  // Handle video loaded metadata
  const handleLoadedMetadata = useCallback((duration) => {
    console.log('Video loaded with duration:', duration)
    setDuration(duration)
    setVideosLoaded(prev => prev + 1)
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

  return (
    <div className="container">
      <div className="header">
        <h1>Tesla Video Viewer</h1>
        <p>Multi-camera synchronized playback for Tesla dashcam recordings</p>
      </div>

      <div className="file-input-section">
        <FileInput onFilesSelected={handleFilesSelected} />
      </div>

      {isLoading && (
        <div className="loading">
          Loading video files...
        </div>
      )}

      {!hasVideos && !isLoading && (
        <div className="no-files">
          <h3>No video files loaded</h3>
          <p>
            Select Tesla video files with the naming format:<br />
            <code>YYYY-MM-DD_HH-MM-SS-{'{camera_type}'}.mp4</code><br />
            Supported cameras: front, back, left_repeater, right_repeater
          </p>
        </div>
      )}

      {hasVideos && (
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
                    console.log('Setting video ref in App for camera:', cameraType, ref)
                    videoRefs.current[cameraType] = ref
                  }
                }}
                onTimeUpdate={handleTimeUpdate}
                onLoadedMetadata={handleLoadedMetadata}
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