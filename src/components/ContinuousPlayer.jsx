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
  const [nextGroupPreloaded, setNextGroupPreloaded] = useState(false) // Track if next group is preloaded
  const [transitioning, setTransitioning] = useState(false) // Track transition state
  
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
  const preloadTimeoutRef = useRef(null) // Track preload timeout
  const isUnmountingRef = useRef(false) // Track if component is unmounting

  // Camera configuration
  const cameras = useMemo(() => ({
    front: { name: 'Front Camera', color: '#00d4ff' },
    back: { name: 'Back Camera', color: '#ff6b6b' },
    left_repeater: { name: 'Left Camera', color: '#4ecdc4' },
    right_repeater: { name: 'Right Camera', color: '#45b7d1' }
  }), [])

  // Get current video group
  const currentGroup = videoGroups[currentGroupIndex]
  
  // Format timestamp function
  const formatTimestamp = useCallback((timestamp) => {
    if (!timestamp) return ''
    
    // Parse timestamp like "2024-12-09_07-23-07" or "2024-12-09_07-23-07-front"
    const match = timestamp.match(/(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})-(\d{2})/)
    if (match) {
      const [, year, month, day, hour, minute, second] = match
      return `${month}/${day}/${year} ${hour}:${minute}:${second}`
    }
    
    return timestamp // Return original if parsing fails
  }, [])
  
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
            
            // Create blob URL directly from the file
            const url = URL.createObjectURL(videoData.file)
            videoUrlsRef.current[groupKey] = url
            resolve()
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

  // Preload next group function
  const preloadNextGroup = useCallback(async () => {
    const nextIndex = currentGroupIndex + 1
    console.log('preloadNextGroup called for nextIndex:', nextIndex)
    
    if (nextIndex >= videoGroups.length) {
      console.log('No next group to preload')
      setNextGroupPreloaded(true)
      return
    }

    const nextGroup = videoGroups[nextIndex]
    console.log('Preloading group:', nextIndex, 'with', Object.keys(nextGroup.videos).length, 'videos')
    
    const preloadPromises = []

    Object.entries(nextGroup.videos).forEach(([cameraType, videoData]) => {
      const groupKey = `${nextIndex}-${cameraType}`
      
      // Only preload if not already loaded
      if (!videoUrlsRef.current[groupKey] && videoData.file) {
        console.log('Preloading video for', groupKey)
        const promise = new Promise((resolve, reject) => {
          try {
            fileRefsRef.current[groupKey] = videoData.file
            
            // Create blob URL directly from the file
            const url = URL.createObjectURL(videoData.file)
            videoUrlsRef.current[groupKey] = url
            console.log('Preloaded URL for', groupKey, ':', url)
            resolve()
          } catch (error) {
            console.error('Failed to preload', groupKey, ':', error)
            reject(error)
          }
        })
        preloadPromises.push(promise)
      } else {
        console.log('Video already preloaded for', groupKey)
      }
    })

    if (preloadPromises.length > 0) {
      try {
        await Promise.all(preloadPromises)
        console.log('All preload promises completed successfully')
        setNextGroupPreloaded(true)
      } catch (error) {
        console.error('Preload error:', error)
        // Handle preload errors silently
        setNextGroupPreloaded(true)
      }
    } else {
      console.log('No videos to preload, all already loaded')
      setNextGroupPreloaded(true)
    }
  }, [currentGroupIndex, videoGroups])

  // Initialize loading queue and start progressive loading
  useEffect(() => {
    console.log('Initialization effect running for group', currentGroupIndex)
    if (initializedRef.current) {
      console.log('Already initialized, skipping')
      return
    }
    
    // Clear previous state
    loadingQueueRef.current = []
    isLoadingRef.current = false
    initializedRef.current = true
    setUrlsReady(false)
    setLoadingProgress({ loaded: 0, total: 0 })
    setNextGroupPreloaded(false)
    
    // Don't clear URLs during initialization - let them persist
    // This prevents premature URL revocation
    
    // Build loading queue for current group only
    const queue = []
    const currentGroup = videoGroups[currentGroupIndex]
    
    if (currentGroup) {
      // Sort cameras to prioritize front camera first
      const sortedCameras = Object.entries(currentGroup.videos).sort(([a], [b]) => {
        if (a === 'front') return -1
        if (b === 'front') return 1
        return 0
      })
      
      sortedCameras.forEach(([cameraType, videoData]) => {
        const groupKey = `${currentGroupIndex}-${cameraType}`
        
        if (!videoUrlsRef.current[groupKey]) {
          queue.push({ groupKey, videoData })
        }
      })
    }
    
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

    // Start preloading next group after a delay
    if (preloadTimeoutRef.current) {
      clearTimeout(preloadTimeoutRef.current)
    }
    console.log('Setting preload timeout for group', currentGroupIndex)
    preloadTimeoutRef.current = setTimeout(() => {
      console.log('Preload timeout triggered for group', currentGroupIndex)
      preloadNextGroup()
    }, 2000) // Start preloading after 2 seconds
  }, [videoGroups, currentGroupIndex, loadNextBatch, preloadNextGroup])
  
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
            // Use the file directly instead of creating a new blob
            url = URL.createObjectURL(file)
            videoUrlsRef.current[groupKey] = url
            fileRefsRef.current[groupKey] = file // Store reference
          } catch (error) {
            console.warn('Failed to create blob URL for camera:', cameraType, error)
          }
        }
      }
      
      if (url) {
        videos[cameraType] = {
          ...videoData,
          url: url
        }
        console.log('currentVideos: Using URL for', cameraType, ':', url)
      } else {
        console.warn('currentVideos: No URL available for', cameraType)
      }
    })
    
    return videos
  }, [currentGroup, currentGroupIndex, urlsReady]) // Add urlsReady dependency

  // Handle group change with smooth transition
  const changeGroup = useCallback((newIndex) => {
    console.log('changeGroup called with newIndex:', newIndex, 'currentIndex:', currentGroupIndex)
    if (newIndex >= 0 && newIndex < videoGroups.length) {
      // Clear any pending timeouts
      if (autoAdvanceTimeoutRef.current) {
        clearTimeout(autoAdvanceTimeoutRef.current)
        autoAdvanceTimeoutRef.current = null
      }
      
      setTransitioning(true)
      
      // Reset state for new group
      setCurrentGroupIndex(newIndex)
      setCurrentTime(0)
      setDuration(0)
      setVideosLoaded(0) // Reset loaded count for new group
      setUrlsReady(false) // Reset URLs ready state
      // Don't reset preload state here - check it below
      // Don't reset initialization flag to prevent URL clearing
      endedVideosRef.current.clear()
      masterVideoRef.current = null
      
      // Force URL creation for the new group first
      const newGroup = videoGroups[newIndex]
      if (newGroup) {
        // Create URLs for the new group immediately
        Object.entries(newGroup.videos).forEach(([cameraType, videoData]) => {
          const groupKey = `${newIndex}-${cameraType}`
          if (!videoUrlsRef.current[groupKey]) {
            const file = fileRefsRef.current[groupKey] || videoData.file
            if (file && file instanceof File) {
              try {
                const url = URL.createObjectURL(file)
                videoUrlsRef.current[groupKey] = url
                fileRefsRef.current[groupKey] = file
                console.log('Created URL for', groupKey, ':', url)
              } catch (error) {
                console.warn('Failed to create blob URL for camera:', cameraType, error)
              }
            }
          }
        })
        
        // Now check if the new group is already preloaded
        const allPreloaded = Object.keys(newGroup.videos).every(cameraType => {
          const groupKey = `${newIndex}-${cameraType}`
          const hasUrl = videoUrlsRef.current[groupKey]
          console.log('Checking preload for', groupKey, ':', hasUrl ? 'YES' : 'NO')
          return hasUrl
        })
        
        console.log('Group', newIndex, 'preload status:', allPreloaded ? 'fully preloaded' : 'not preloaded')
        
        if (allPreloaded) {
          console.log('Group is preloaded, setting URLs ready')
          setUrlsReady(true)
          setNextGroupPreloaded(true)
          // Hide transition overlay after a short delay to show smooth transition
          setTimeout(() => {
            setTransitioning(false)
          }, 200) // Reduced from 500ms
        } else {
          console.log('Group is not preloaded, will load videos')
          // Hide transition overlay after videos are loaded
          setTimeout(() => {
            setTransitioning(false)
          }, 300) // Reduced from 1000ms
        }
      } else {
        console.log('No group found for index', newIndex)
        // Hide transition overlay if no group found
        setTimeout(() => {
          setTransitioning(false)
        }, 200) // Reduced from 500ms
      }
      
      // Start preloading next group
      if (preloadTimeoutRef.current) {
        clearTimeout(preloadTimeoutRef.current)
      }
      console.log('Setting preload timeout in changeGroup for next group')
      preloadTimeoutRef.current = setTimeout(() => {
        console.log('Preload timeout triggered in changeGroup')
        preloadNextGroup()
      }, 1000)
    }
  }, [videoGroups, currentGroupIndex, preloadNextGroup])

  // Auto-advance to next group when current group ends
  const handleGroupEnded = useCallback(() => {
    if (currentGroupIndex < videoGroups.length - 1) {
      const nextIndex = currentGroupIndex + 1
      
      // If next group is preloaded, transition immediately
      if (nextGroupPreloaded) {
        changeGroup(nextIndex)
        
        // Wait for videos to be ready before auto-playing
        const checkVideosReady = () => {
          const videoElements = document.querySelectorAll('video')
          
          if (videoElements.length > 0) {
            // Check if videos are ready to play
            const readyVideos = Array.from(videoElements).filter(video => 
              video.readyState >= 2 // HAVE_CURRENT_DATA
            )
            
            // Start playing if all available videos are ready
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
              // Try again in 200ms (faster retry for preloaded videos)
              setTimeout(checkVideosReady, 200)
            }
          } else {
            // Try again in 200ms
            setTimeout(checkVideosReady, 200)
          }
        }
        
        // Start checking after a short delay
        setTimeout(checkVideosReady, 500)
      } else {
        // Fallback: if not preloaded, use original logic
        changeGroup(nextIndex)
        
        const checkVideosReady = () => {
          const videoElements = document.querySelectorAll('video')
          
          if (videoElements.length > 0) {
            const readyVideos = Array.from(videoElements).filter(video => 
              video.readyState >= 2
            )
            
            // Start playing if all available videos are ready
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
              })
            } else {
              setTimeout(checkVideosReady, 100) // Reduced from 500ms
            }
          } else {
            setTimeout(checkVideosReady, 100) // Reduced from 500ms
          }
        }
        
        setTimeout(checkVideosReady, 200) // Reduced from 1000ms
      }
    } else {
      // Reached the end of all groups
      setIsPlaying(false)
    }
  }, [currentGroupIndex, videoGroups.length, changeGroup, nextGroupPreloaded])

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
          
          // Start playing if at least one video successfully started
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
      
      // Mark URLs as ready if all available videos are loaded
      if (newCount === expectedVideos) {
        setUrlsReady(true)
        // Hide transition overlay when all videos are loaded
        setTimeout(() => {
          setTransitioning(false)
        }, 100) // Reduced from 200ms
      }
      
      return newCount
    })
  }, [currentVideos])

  // Handle video ended
  const handleVideoEnded = useCallback((videoElement) => {
    endedVideosRef.current.add(videoElement)
    
    // Auto-advance to next group when ANY video ends (not all videos)
    // Clear any existing auto-advance timeout
    if (autoAdvanceTimeoutRef.current) {
      clearTimeout(autoAdvanceTimeoutRef.current)
    }
    
    // Auto-advance to next group after a short delay
    if (currentGroupIndex < videoGroups.length - 1) {
      setIsAutoAdvancing(true)
      // Shorter delay if next group is preloaded
      const delay = nextGroupPreloaded ? 300 : 1000
      autoAdvanceTimeoutRef.current = setTimeout(() => {
        setIsAutoAdvancing(false)
        handleGroupEnded()
      }, delay)
    } else {
      setIsPlaying(false)
      endedVideosRef.current.clear()
      masterVideoRef.current = null
    }
  }, [currentGroupIndex, videoGroups.length, handleGroupEnded, nextGroupPreloaded])

  // Handle video error
  const handleVideoError = useCallback((videoElement, cameraType) => {
    console.warn('Video error for camera:', cameraType, videoElement.error)
    
    // Only retry if the error is a network error (blob URL not found)
    if (videoElement.error && videoElement.error.code === 4) { // MEDIA_ELEMENT_ERROR_NETWORK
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
            
            // Create a new blob URL directly from the file
            const newUrl = URL.createObjectURL(file)
            videoUrlsRef.current[groupKey] = newUrl
            
            // Force a re-render by updating the videos
            setVideosLoaded(prev => prev) // Trigger re-render
          } catch (error) {
            console.error('Failed to recreate blob URL for camera:', cameraType, error)
          }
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
      
      // Don't reset initialization flag to prevent URL clearing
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
      
      // Don't reset initialization flag to prevent URL clearing
      changeGroup(currentGroupIndex + 1)
    }
  }, [currentGroupIndex, videoGroups.length, changeGroup])

  // Cleanup on unmount - disabled for now to prevent premature URL revocation
  useEffect(() => {
    return () => {
      console.log('Component unmounting - skipping URL cleanup to prevent errors')
      
      // Only clean up timeouts, not URLs
      if (syncTimeoutRef.current) {
        clearTimeout(syncTimeoutRef.current)
      }
      if (autoAdvanceTimeoutRef.current) {
        clearTimeout(autoAdvanceTimeoutRef.current)
      }
      if (preloadTimeoutRef.current) {
        clearTimeout(preloadTimeoutRef.current)
      }
    }
  }, [])

  const hasVideos = Object.keys(currentVideos).length > 0

  // Add a fallback to ensure videos are considered loaded
  useEffect(() => {
    if (hasVideos && videosLoaded === 0) {
      const expectedVideos = Object.keys(currentVideos).length
      
      // Fallback: if videos don't load within 3 seconds, consider all expected videos loaded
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
        <h1>Tesla Video Viewer - Folder Playback</h1>
        <p>Playing {currentGroupIndex + 1} of {videoGroups.length} videos</p>
        {isAutoAdvancing && (
          <div style={{ 
            background: nextGroupPreloaded ? 'rgba(76, 205, 196, 0.1)' : 'rgba(255, 107, 107, 0.1)', 
            border: nextGroupPreloaded ? '1px solid rgba(76, 205, 196, 0.3)' : '1px solid rgba(255, 107, 107, 0.3)',
            color: nextGroupPreloaded ? '#4ecdc4' : '#ff6b6b',
            padding: '10px',
            borderRadius: '6px',
            marginTop: '10px',
            fontWeight: '600'
          }}>
            {nextGroupPreloaded ? '⚡' : '⏭️'} Auto-advancing to next group...
            {nextGroupPreloaded && <span style={{ marginLeft: '10px', fontSize: '14px' }}>(Preloaded - Fast transition)</span>}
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
            {formatTimestamp(currentGroup?.timestamp)}
            {isAutoAdvancing && (
              <span style={{ marginLeft: '10px', color: '#ff6b6b' }}>
                Auto-advancing...
              </span>
            )}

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
            ← Back to Selection
          </button>
        </div>
      </div>

      {!hasVideos && (
        <div className="no-files">
          <h3>No video files in current group</h3>
          <p>Group {currentGroupIndex + 1} of {videoGroups.length} ({formatTimestamp(currentGroup?.timestamp)}) doesn't contain any valid video files.</p>
        </div>
      )}



      {hasVideos && (urlsReady || videosLoaded > 0) && (
        <>
          {transitioning && (
            <div 
              className="transition-overlay"
              style={{
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor: 'rgba(0, 0, 0, 0.3)',
                zIndex: 1000,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                pointerEvents: 'none'
              }}
            >
              <div 
                className="transition-message"
                style={{
                  background: 'rgba(0, 0, 0, 0.8)',
                  color: 'white',
                  padding: '20px 40px',
                  borderRadius: '10px',
                  fontSize: '18px',
                  fontWeight: '600'
                }}
              >
                ⏳ Loading next group...
              </div>
            </div>
          )}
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