import React, { forwardRef, useEffect, useRef, useCallback, memo } from 'react'

const CameraView = forwardRef(({ 
  cameraType, 
  camera, 
  video, 
  isVisible, 
  onToggle, 
  currentTime,
  videoRef, 
  onTimeUpdate, 
  onLoadedMetadata 
}, ref) => {
  const videoElementRef = useRef(null)

  // Restore current time when video element is recreated (but not on every time update)
  useEffect(() => {
    if (videoElementRef.current && currentTime > 0) {
      const video = videoElementRef.current
      // Only restore if the video is significantly out of sync
      if (Math.abs(video.currentTime - currentTime) > 0.5) {
        console.log(`Restoring time for ${cameraType}:`, currentTime)
        video.currentTime = currentTime
      }
    }
  }, [videoElementRef.current, cameraType]) // Removed currentTime dependency

  const handleTimeUpdate = useCallback(() => {
    if (videoElementRef.current) {
      onTimeUpdate(videoElementRef.current.currentTime)
    }
  }, [onTimeUpdate])

  const handleLoadedMetadata = useCallback(() => {
    if (videoElementRef.current) {
      const video = videoElementRef.current
      console.log(`Video metadata loaded for ${cameraType}:`, {
        duration: video.duration,
        videoWidth: video.videoWidth,
        videoHeight: video.videoHeight,
        width: video.width,
        height: video.height
      })
      onLoadedMetadata(video.duration)
    }
  }, [onLoadedMetadata, cameraType])

  const handlePlay = useCallback(() => {
    // Ensure all videos are synchronized when one starts playing
    if (videoElementRef.current) {
      const currentTime = videoElementRef.current.currentTime
      onTimeUpdate(currentTime)
    }
  }, [onTimeUpdate])

  const handlePause = useCallback(() => {
    // Handle pause event if needed
  }, [])

  // Remove the onCanPlay handler to prevent constant re-rendering
  // const handleCanPlay = useCallback(() => {
  //   console.log('Video can play for camera:', cameraType)
  // }, [cameraType])

  const handleLoadStart = useCallback(() => {
    console.log('Video load started for camera:', cameraType)
  }, [cameraType])

  const handleError = useCallback((e) => {
    console.log('Video error for camera:', cameraType, e)
  }, [cameraType])

  if (!video) {
    return null
  }

  return (
    <div className={`camera-view ${!isVisible ? 'hidden' : ''}`}>
      <div className="camera-header">
        <div className="camera-title" style={{ color: camera.color }}>
          {camera.name}
        </div>
        <button
          className={`camera-toggle ${isVisible ? 'active' : ''}`}
          onClick={onToggle}
        >
          {isVisible ? 'Hide' : 'Show'}
        </button>
      </div>
      
      <div className="video-container">
        <video
          key={`${cameraType}-${video.timestamp}`}
          ref={(element) => {
            if (element && element !== videoElementRef.current) {
              videoElementRef.current = element
              console.log('Video element ref set for camera:', cameraType, element)
              videoRef(element)
            }
          }}
          src={video.url}
          onTimeUpdate={handleTimeUpdate}
          onLoadedMetadata={handleLoadedMetadata}
          onPlay={handlePlay}
          onPause={handlePause}
          // Removed onCanPlay to prevent constant re-rendering
          onError={handleError}
          onLoadStart={handleLoadStart}
          muted
          playsInline
          controls
          style={{ width: '100%', height: 'auto', minHeight: '200px', backgroundColor: '#000' }}
        />
      </div>
      
      <div style={{ 
        marginTop: '10px', 
        fontSize: '0.9rem', 
        color: '#888',
        textAlign: 'center' 
      }}>
        {video.timestamp}
      </div>
    </div>
  )
})

CameraView.displayName = 'CameraView'

export default memo(CameraView) 