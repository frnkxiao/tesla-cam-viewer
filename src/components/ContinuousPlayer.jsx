import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react'
import CameraView from './CameraView'
import VideoControls from './VideoControls'

function ContinuousPlayer({ videoGroups, onBackToFileInput }) {
  const [currentGroupIndex, setCurrentGroupIndex] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [selectedCameras, setSelectedCameras] = useState(['front', 'back', 'left_repeater', 'right_repeater'])
  const [videosLoaded, setVideosLoaded] = useState(0)
  const [isLoading, setIsLoading] = useState(false)
  const [isAutoAdvancing, setIsAutoAdvancing] = useState(false)
  const [urlsReady, setUrlsReady] = useState(false) // Track when URLs are ready
  const [loadingProgress, setLoadingProgress] = useState({ loaded: 0, total: 0 })
  
  const videoRefs = useRef({})
  const syncTimeoutRef = useRef(null)
  const lastTimeUpdateRef = useRef(0)
  const masterVideoRef = useRef(null)
  const endedVideosRef = useRef(new Set())
  const autoAdvanceTimeoutRef = useRef(null)
  const videoUrlsRef = useRef({}) // Store blob URLs for each group
  const fileRefsRef = useRef({}) // Store file references to prevent garbage collection
  const blobRefsRef = useRef({}) // Store blob objects to prevent garbage collection
  const loadingQueueRef = useRef([]) // Queue of videos to load
  const isLoadingRef = useRef(false) // Track if loading is in progress
  const initializedRef = useRef(false) // Track if initialization has happened

  // Camera configuration
  const cameras = useMemo(() => ({
    front: { name: 'Front Camera', color: '#00d4ff' },
    back: { name: 'Back Camera', color: '#ff6b6b' },
    left_repeater: { name: 'Left Camera', color: '#4ecdc4' },
    right_repeater: { name: 'Right Camera', color: '#45b7d1' }
  }), [])

  // Get current video group
  const currentGroup = videoGroups[currentGroupIndex]
  
  // Progressive loading function
  const loadNextBatch = useCallback(async () => {
    if (isLoadingRef.current || loadingQueueRef.current.length === 0) return
    
    isLoadingRef.current = true
    const batchSize = 4
    const batch = loadingQueueRef.current.splice(0, batchSize)
    
    const loadPromises = batch.map(({ groupKey, videoData }) => {
      return new Promise((resolve, reject) => {
        try {
          if (videoData.file && videoData.file instanceof File) {
            // Store file reference
            fileRefsRef.current[groupKey] = videoData.file
            
            const reader = new FileReader()
            reader.onload = () => {
              try {
                const blob = new Blob([reader.result], { type: videoData.file.type })
                blobRefsRef.current[groupKey] = blob
                videoUrlsRef.current[groupKey] = URL.createObjectURL(blob)
                resolve()
              } catch (error) {
                reject(error)
              }
            }
            reader.onerror = () => {
              reject(reader.error)
            }
            reader.readAsArrayBuffer(videoData.file)
          } else {
            reject(new Error('Invalid file object'))
          }
        } catch (error) {
          reject(error)
        }
      })
    })
    
    try {
      await Promise.all(loadPromises)
      
      // Update progress
      setLoadingProgress(prev => {
        const newLoaded = prev.loaded + batch.length
        
        // If this is the first batch, mark URLs as ready
        if (newLoaded === batchSize) {
          setUrlsReady(true)
        }
        
        return { ...prev, loaded: newLoaded }
      })
      
      // If there are more videos to load, schedule next batch
      if (loadingQueueRef.current.length > 0) {
        setTimeout(() => {
          isLoadingRef.current = false
          loadNextBatch()
        }, 100) // Small delay between batches
      } else {
        isLoadingRef.current = false
      }
    } catch (error) {
      isLoadingRef.current = false
    }
  }, []) // Remove loadingProgress dependency
  
  // Initialize loading queue and start progressive loading
  useEffect(() => {
    if (initializedRef.current) {
      return
    }
    
    // Clear previous state
    loadingQueueRef.current = []
    isLoadingRef.current = false
    initializedRef.current = true
    setUrlsReady(false)
    setLoadingProgress({ loaded: 0, total: 0 })
    
    // Clear existing URLs for first group to ensure proper loading
    if (videoGroups.length > 0) {
      Object.keys(videoGroups[0].videos).forEach(cameraType => {
        const groupKey = `0-${cameraType}`
        if (videoUrlsRef.current[groupKey]) {
          URL.revokeObjectURL(videoUrlsRef.current[groupKey])
          delete videoUrlsRef.current[groupKey]
        }
      })
    }
    
    // Build loading queue
    const queue = []
    videoGroups.forEach((group, groupIndex) => {
      // Sort cameras to prioritize front camera first
      const sortedCameras = Object.entries(group.videos).sort(([a], [b]) => {
        if (a === 'front') return -1
        if (b === 'front') return 1
        return 0
      })
      
      sortedCameras.forEach(([cameraType, videoData]) => {
        const groupKey = `${groupIndex}-${cameraType}`
        
        // Always add first group to queue, check others
        if (groupIndex === 0) {
          queue.push({ groupKey, videoData })
        } else if (!videoUrlsRef.current[groupKey]) {
          queue.push({ groupKey, videoData })
        }
      })
    })
    
    loadingQueueRef.current = queue
    setLoadingProgress({ loaded: 0, total: queue.length })
    
    // Start loading if there are videos to load
    if (queue.length > 0) {
      // Use setTimeout to ensure this runs after the effect completes
      setTimeout(() => {
        loadNextBatch()
      }, 0)
    } else {
      setUrlsReady(true)
    }
  }, [videoGroups]) // Remove loadNextBatch dependency
  
  // Get current videos with URLs
  const currentVideos = useMemo(() => {
    if (!currentGroup) return {}
    
    const videos = {}
    Object.entries(currentGroup.videos).forEach(([cameraType, videoData]) => {
      const groupKey = `${currentGroupIndex}-${cameraType}`
      let url = videoUrlsRef.current[groupKey]
      
      // If URL doesn't exist, try to create it
      if (!url) {
        const file = fileRefsRef.current[groupKey] || videoData.file
        if (file && file instanceof File) {
          try {
            url = URL.createObjectURL(file)
            videoUrlsRef.current[groupKey] = url
            fileRefsRef.current[groupKey] = file // Store reference
          } catch (error) {
            // Handle error silently
          }
        }
      }
      
      if (url) {
        videos[cameraType] = {
          ...videoData,
          url: url
        }
      }
    })
    
    return videos
  }, [currentGroup, currentGroupIndex, urlsReady]) // Add urlsReady dependency

  // Handle group change
  const changeGroup = useCallback((newIndex) => {
    if (newIndex >= 0 && newIndex < videoGroups.length) {
      // Clear any pending timeouts
      if (autoAdvanceTimeoutRef.current) {
        clearTimeout(autoAdvanceTimeoutRef.current)
        autoAdvanceTimeoutRef.current = null
      }
      
      // Reset state for new group
      setCurrentGroupIndex(newIndex)
      setCurrentTime(0)
      setDuration(0)
      setVideosLoaded(0) // Reset loaded count for new group
      setUrlsReady(false) // Reset URLs ready state
      initializedRef.current = false // Reset initialization flag
      endedVideosRef.current.clear()
      masterVideoRef.current = null
    }
  }, [videoGroups, currentGroupIndex])

  // Auto-advance to next group when current group ends
  const handleGroupEnded = useCallback(() => {
    if (currentGroupIndex < videoGroups.length - 1) {
      const nextIndex = currentGroupIndex + 1
      changeGroup(nextIndex)
      
      // Wait for videos to be ready before auto-playing
      const checkVideosReady = () => {
        const videoElements = document.querySelectorAll('video')
        
        if (videoElements.length > 0) {
          // Check if videos are ready to play
          const readyVideos = Array.from(videoElements).filter(video => 
            video.readyState >= 2 // HAVE_CURRENT_DATA
          )
          
          if (readyVideos.length === videoElements.length) {
            setIsPlaying(true)
            endedVideosRef.current.clear()
            masterVideoRef.current = null
            
            const playPromises = Array.from(videoElements).map((video, index) => {
              return video.play()
                .then(() => {
                  if (!masterVideoRef.current) {
                    masterVideoRef.current = video
                  }
                  return true
                })
                .catch(err => {
                  return false
                })
            })
            
            Promise.all(playPromises).then(results => {
              const successCount = results.filter(Boolean).length
              // Handle success/failure silently
            })
          } else {
            // Try again in 500ms
            setTimeout(checkVideosReady, 500)
          }
        } else {
          // Try again in 500ms
          setTimeout(checkVideosReady, 500)
        }
      }
      
      // Start checking after a short delay
      setTimeout(checkVideosReady, 1000)
    } else {
      // Reached the end of all groups
      setIsPlaying(false)
    }
  }, [currentGroupIndex, videoGroups.length, changeGroup])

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
    const videoElements = document.querySelectorAll('video')
    
    if (isPlaying) {
      videoElements.forEach((video, index) => {
        video.pause()
      })
      setIsPlaying(false)
      
      // Clear auto-advance timeout
      if (autoAdvanceTimeoutRef.current) {
        clearTimeout(autoAdvanceTimeoutRef.current)
        autoAdvanceTimeoutRef.current = null
      }
    } else {
      if (videoElements.length > 0) {
        endedVideosRef.current.clear()
        
        const targetTime = currentTime > 0 ? currentTime : (videoElements[0].currentTime || 0)
        
        videoElements.forEach((video, index) => {
          if (Math.abs(video.currentTime - targetTime) > 0.1) {
            video.currentTime = targetTime
          }
        })
        
        const playPromises = Array.from(videoElements).map((video, index) => {
          return video.play()
            .then(() => {
              if (!masterVideoRef.current) {
                masterVideoRef.current = video
              }
              return true
            })
            .catch(err => {
              return false
            })
        })
        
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
    
    const videoElements = document.querySelectorAll('video')
    videoElements.forEach((video, index) => {
      video.currentTime = clampedTime
    })
    setCurrentTime(clampedTime)
  }, [duration])

  // Handle video time update
  const handleTimeUpdate = useCallback((time) => {
    const now = Date.now()
    if (now - lastTimeUpdateRef.current < 100) {
      return
    }
    lastTimeUpdateRef.current = now
    
    const videoElements = document.querySelectorAll('video')
    const currentVideo = Array.from(videoElements).find(video => Math.abs(video.currentTime - time) < 0.01)
    
    if (masterVideoRef.current && currentVideo !== masterVideoRef.current) {
      return
    }
    
    if (time < 0.01 && currentTime > 0.1) {
      return
    }
    
    setCurrentTime(time)
    
    if (syncTimeoutRef.current) {
      clearTimeout(syncTimeoutRef.current)
    }
    
    syncTimeoutRef.current = setTimeout(() => {
      const syncTime = masterVideoRef.current ? masterVideoRef.current.currentTime : time
      
      if (syncTime > 0.01) {
        videoElements.forEach((video, index) => {
          if (video !== masterVideoRef.current && Math.abs(video.currentTime - syncTime) > 0.2) {
            video.currentTime = syncTime
          }
        })
      }
    }, 200)
  }, [currentTime])

  // Handle video loaded metadata
  const handleLoadedMetadata = useCallback((duration) => {
    setDuration(duration)
    setVideosLoaded(prev => {
      const newCount = prev + 1
      const expectedVideos = Object.keys(currentVideos).length
      
      // If all videos are loaded, mark URLs as ready
      if (newCount === expectedVideos) {
        setUrlsReady(true)
      }
      
      return newCount
    })
  }, [currentVideos])

  // Handle video ended
  const handleVideoEnded = useCallback((videoElement) => {
    endedVideosRef.current.add(videoElement)
    
    const videoElements = document.querySelectorAll('video')
    
    if (endedVideosRef.current.size === videoElements.length) {
      // Clear any existing auto-advance timeout
      if (autoAdvanceTimeoutRef.current) {
        clearTimeout(autoAdvanceTimeoutRef.current)
      }
      
      // Auto-advance to next group after a short delay
      if (currentGroupIndex < videoGroups.length - 1) {
        setIsAutoAdvancing(true)
        autoAdvanceTimeoutRef.current = setTimeout(() => {
          setIsAutoAdvancing(false)
          handleGroupEnded()
        }, 1000) // 1 second delay between groups
      } else {
        setIsPlaying(false)
        endedVideosRef.current.clear()
        masterVideoRef.current = null
      }
    }
  }, [currentGroupIndex, videoGroups.length, handleGroupEnded])

  // Handle video error
  const handleVideoError = useCallback((videoElement, cameraType) => {
    // Try to get the original file from the video groups
    const groupKey = `${currentGroupIndex}-${cameraType}`
    const originalGroup = videoGroups[currentGroupIndex]
    const originalVideoData = originalGroup?.videos[cameraType]
    
    // Try to get the file from the original source
    const file = originalVideoData?.file || fileRefsRef.current[groupKey]
    
    if (file && file instanceof File) {
      try {
        // Revoke the old URL if it exists
        if (videoUrlsRef.current[groupKey]) {
          URL.revokeObjectURL(videoUrlsRef.current[groupKey])
        }
        
        // Create a new blob URL
        const newUrl = URL.createObjectURL(file)
        videoUrlsRef.current[groupKey] = newUrl
        
        // Test the new URL immediately
        fetch(newUrl)
          .then(response => {
            if (!response.ok) {
              // Handle error silently
            }
          })
          .catch(error => {
            // Handle error silently
          })
        
        // Force a re-render by updating the videos
        setVideosLoaded(prev => prev) // Trigger re-render
      } catch (error) {
        // Handle error silently
      }
    }
  }, [currentGroupIndex, videoGroups])

  // Toggle camera visibility
  const toggleCamera = useCallback((cameraType) => {
    setSelectedCameras(prev => 
      prev.includes(cameraType) 
        ? prev.filter(c => c !== cameraType)
        : [...prev, cameraType]
    )
  }, [])

  // Navigation functions
  const goToPreviousGroup = useCallback(() => {
    if (currentGroupIndex > 0) {
      // Clear any pending auto-advance
      if (autoAdvanceTimeoutRef.current) {
        clearTimeout(autoAdvanceTimeoutRef.current)
        autoAdvanceTimeoutRef.current = null
      }
      setIsAutoAdvancing(false)
      setIsPlaying(false) // Stop playback when manually navigating
      
      // Reset initialization flag to allow loading for new group
      initializedRef.current = false
      changeGroup(currentGroupIndex - 1)
    }
  }, [currentGroupIndex, changeGroup])

  const goToNextGroup = useCallback(() => {
    if (currentGroupIndex < videoGroups.length - 1) {
      // Clear any pending auto-advance
      if (autoAdvanceTimeoutRef.current) {
        clearTimeout(autoAdvanceTimeoutRef.current)
        autoAdvanceTimeoutRef.current = null
      }
      setIsAutoAdvancing(false)
      setIsPlaying(false) // Stop playback when manually navigating
      
      // Reset initialization flag to allow loading for new group
      initializedRef.current = false
      changeGroup(currentGroupIndex + 1)
    }
  }, [currentGroupIndex, videoGroups.length, changeGroup])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      // Clean up all blob URLs
      Object.values(videoUrlsRef.current).forEach(url => {
        URL.revokeObjectURL(url)
      })
      if (syncTimeoutRef.current) {
        clearTimeout(syncTimeoutRef.current)
      }
      if (autoAdvanceTimeoutRef.current) {
        clearTimeout(autoAdvanceTimeoutRef.current)
      }
    }
  }, [])

  const hasVideos = Object.keys(currentVideos).length > 0

  // Add a fallback to ensure videos are considered loaded
  useEffect(() => {
    if (hasVideos && videosLoaded === 0) {
      const expectedVideos = Object.keys(currentVideos).length
      
      // Fallback: if videos don't load within 3 seconds, consider them loaded
      const fallbackTimer = setTimeout(() => {
        if (videosLoaded === 0) {
          setVideosLoaded(expectedVideos)
        }
      }, 3000)
      
      return () => clearTimeout(fallbackTimer)
    }
  }, [hasVideos, videosLoaded, currentVideos])

  // Consider videos loaded if we have any videos and they're ready
  useEffect(() => {
    if (hasVideos && videosLoaded === 0) {
      const expectedVideos = Object.keys(currentVideos).length
      if (expectedVideos > 0) {
        // Check if videos are actually ready by looking at the DOM
        const videoElements = document.querySelectorAll('video')
        if (videoElements.length > 0) {
          // Give a small delay for videos to load metadata
          setTimeout(() => {
            if (videosLoaded === 0) {
              setVideosLoaded(expectedVideos)
            }
          }, 1000)
        }
      }
    }
  }, [hasVideos, videosLoaded, currentVideos])

  return (
    <div className="continuous-player">
      <div className="header">
        <h1>Tesla Video Viewer - Continuous Playback</h1>
        <p>Playing {videoGroups.length} video groups in sequence</p>
        {isAutoAdvancing && (
          <div style={{ 
            background: 'rgba(255, 107, 107, 0.1)', 
            border: '1px solid rgba(255, 107, 107, 0.3)',
            color: '#ff6b6b',
            padding: '10px',
            borderRadius: '6px',
            marginTop: '10px',
            fontWeight: '600'
          }}>
            ⏭️ Auto-advancing to next group...
          </div>
        )}
        <div className="group-navigation">
          <button 
            onClick={goToPreviousGroup}
            disabled={currentGroupIndex === 0}
            className="nav-button"
          >
            ← Previous Group
          </button>
          <span className="group-info">
            Group {currentGroupIndex + 1} of {videoGroups.length}: {currentGroup?.timestamp}
            {isAutoAdvancing && (
              <span style={{ marginLeft: '10px', color: '#ff6b6b' }}>
                Auto-advancing...
              </span>
            )}
            <br />
            <small>Videos: {videosLoaded}/{Object.keys(currentVideos).length} loaded</small>
          </span>
          <button 
            onClick={goToNextGroup}
            disabled={currentGroupIndex === videoGroups.length - 1}
            className="nav-button"
          >
            Next Group →
          </button>
          <button 
            onClick={onBackToFileInput}
            className="back-button"
          >
            ← Back to File Selection
          </button>
        </div>
      </div>

      {!hasVideos && (
        <div className="no-files">
          <h3>No video files in current group</h3>
          <p>Group {currentGroupIndex + 1} doesn't contain any valid video files.</p>
        </div>
      )}



      {hasVideos && (urlsReady || videosLoaded > 0) && (
        <>
          <div className="camera-grid">
            {Object.keys(cameras).map(cameraType => {
              const video = currentVideos[cameraType]
              
              // If no video for this camera, create a placeholder
              if (!video) {
                return (
                  <div key={`${cameraType}-${currentGroupIndex}`} className="camera-view">
                    <div className="camera-header">
                      <div className="camera-title" style={{ color: cameras[cameraType].color }}>
                        {cameras[cameraType].name}
                      </div>
                      <button
                        className={`camera-toggle ${selectedCameras.includes(cameraType) ? 'active' : ''}`}
                        onClick={() => toggleCamera(cameraType)}
                      >
                        {selectedCameras.includes(cameraType) ? 'Hide' : 'Show'}
                      </button>
                    </div>
                    <div className="video-container" style={{ 
                      display: 'flex', 
                      alignItems: 'center', 
                      justifyContent: 'center',
                      minHeight: '200px',
                      backgroundColor: '#000',
                      color: '#666'
                    }}>
                      No video available
                    </div>
                  </div>
                )
              }
              
              return (
                <CameraView
                  key={`${cameraType}-${currentGroupIndex}`}
                  cameraType={cameraType}
                  camera={cameras[cameraType]}
                  video={video}
                  isVisible={selectedCameras.includes(cameraType)}
                  onToggle={() => toggleCamera(cameraType)}
                  currentTime={currentTime}
                  videoRef={(ref) => {
                    if (ref && ref !== videoRefs.current[cameraType]) {
                      videoRefs.current[cameraType] = ref
                      
                      // Force the video to load metadata
                      if (ref && video?.url) {
                        ref.load()
                      }
                    }
                  }}
                  onTimeUpdate={handleTimeUpdate}
                  onLoadedMetadata={handleLoadedMetadata}
                  onVideoEnded={handleVideoEnded}
                  onVideoError={(videoElement) => handleVideoError(videoElement, cameraType)}
                />
              )
            })}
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

export default ContinuousPlayer 