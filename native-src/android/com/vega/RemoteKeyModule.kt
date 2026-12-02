package com.vega

import android.view.KeyEvent
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.facebook.react.uimanager.ViewManager

/**
 * Coordinates hardware remote / D-pad key interception from MainActivity.dispatchKeyEvent
 * while the video player is active, forwarding clean events to JS via DeviceEventEmitter.
 */
object RemoteKeyDispatcher {
    @Volatile
    private var playerActive: Boolean = false

    @Volatile
    private var interceptNavigationKeys: Boolean = false

    @Volatile
    private var activeModule: RemoteKeyModule? = null

    fun attach(module: RemoteKeyModule) {
        activeModule = module
    }

    fun detach(module: RemoteKeyModule) {
        if (activeModule === module) {
            activeModule = null
            playerActive = false
            interceptNavigationKeys = false
        }
    }

    fun setPlayerState(active: Boolean, interceptNav: Boolean) {
        playerActive = active
        interceptNavigationKeys = active && interceptNav
    }

    fun setInterceptNavigation(interceptNav: Boolean) {
        interceptNavigationKeys = playerActive && interceptNav
    }

    private data class MappedKey(
        val name: String,
        val mediaAction: String? = null,
        val isNavigationKey: Boolean = false,
        val allowRepeat: Boolean = false,
    )

    private fun mapKeyCode(keyCode: Int): MappedKey? = when (keyCode) {
        KeyEvent.KEYCODE_DPAD_LEFT -> MappedKey("DPAD_LEFT", isNavigationKey = true, allowRepeat = true)
        KeyEvent.KEYCODE_DPAD_RIGHT -> MappedKey("DPAD_RIGHT", isNavigationKey = true, allowRepeat = true)
        KeyEvent.KEYCODE_DPAD_UP -> MappedKey("DPAD_UP", isNavigationKey = true, allowRepeat = false)
        KeyEvent.KEYCODE_DPAD_DOWN -> MappedKey("DPAD_DOWN", isNavigationKey = true, allowRepeat = false)
        KeyEvent.KEYCODE_DPAD_CENTER,
        KeyEvent.KEYCODE_ENTER,
        KeyEvent.KEYCODE_NUMPAD_ENTER,
        KeyEvent.KEYCODE_SPACE -> MappedKey("DPAD_CENTER", isNavigationKey = true, allowRepeat = false)
        KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE -> MappedKey("MEDIA_PLAY_PAUSE", mediaAction = "toggle")
        KeyEvent.KEYCODE_MEDIA_PLAY -> MappedKey("MEDIA_PLAY_PAUSE", mediaAction = "play")
        KeyEvent.KEYCODE_MEDIA_PAUSE -> MappedKey("MEDIA_PLAY_PAUSE", mediaAction = "pause")
        KeyEvent.KEYCODE_MEDIA_REWIND -> MappedKey("MEDIA_REWIND", allowRepeat = true)
        KeyEvent.KEYCODE_MEDIA_FAST_FORWARD -> MappedKey("MEDIA_FAST_FORWARD", allowRepeat = true)
        KeyEvent.KEYCODE_MENU -> MappedKey("MENU")
        KeyEvent.KEYCODE_BACK -> MappedKey("BACK")
        else -> null
    }

    fun handleDispatchKeyEvent(event: KeyEvent?): Boolean {
        if (event == null || !playerActive) return false
        val mapped = mapKeyCode(event.keyCode) ?: return false

        // When HUD/Drawer is open, let native Android focus navigation & Pressable onClick handle D-pad keys.
        if (mapped.isNavigationKey && !interceptNavigationKeys) {
            return false
        }

        if (event.action == KeyEvent.ACTION_DOWN) {
            if (event.repeatCount == 0 || mapped.allowRepeat) {
                activeModule?.emitKey(mapped.name, event.keyCode, event.repeatCount, mapped.mediaAction)
            }
            return true
        }

        if (event.action == KeyEvent.ACTION_UP) {
            // Consume matching UP event so Android does not fire duplicate selection or back behavior.
            return true
        }

        return false
    }
}

class RemoteKeyModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext), LifecycleEventListener {

    init {
        RemoteKeyDispatcher.attach(this)
        reactContext.addLifecycleEventListener(this)
    }

    override fun getName(): String = "AltStreamRemoteKeys"

    @ReactMethod
    fun setPlayerActive(active: Boolean, interceptNavigationKeys: Boolean) {
        RemoteKeyDispatcher.setPlayerState(active, interceptNavigationKeys)
    }

    @ReactMethod
    fun setInterceptNavigationKeys(interceptNavigationKeys: Boolean) {
        RemoteKeyDispatcher.setInterceptNavigation(interceptNavigationKeys)
    }

    @ReactMethod
    fun addListener(eventName: String) {}

    @ReactMethod
    fun removeListeners(count: Int) {}

    fun emitKey(key: String, keyCode: Int, repeatCount: Int, mediaAction: String?) {
        if (!reactContext.hasActiveReactInstance()) return
        val params = Arguments.createMap().apply {
            putString("key", key)
            putInt("keyCode", keyCode)
            putInt("repeatCount", repeatCount)
            putString("action", "down")
            if (mediaAction != null) {
                putString("mediaAction", mediaAction)
            }
        }
        reactContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit("onAltStreamRemoteKey", params)
    }

    override fun invalidate() {
        RemoteKeyDispatcher.detach(this)
        reactContext.removeLifecycleEventListener(this)
        super.invalidate()
    }

    override fun onHostResume() {}

    override fun onHostPause() {}

    override fun onHostDestroy() {
        RemoteKeyDispatcher.detach(this)
    }
}

class RemoteKeyPackage : ReactPackage {
    override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
        listOf(RemoteKeyModule(reactContext))

    override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
        emptyList()
}
