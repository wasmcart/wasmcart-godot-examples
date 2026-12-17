# Exercise the real main scene, unload it and allow the audio mixer to
# release pending playbacks before shutting down the dummy audio driver.
extends SceneTree

func _initialize() -> void:
	call_deferred("run_scene")

func run_scene() -> void:
	var scene := load(ProjectSettings.get_setting("application/run/main_scene")) as PackedScene
	if not scene or change_scene_to_packed(scene) != OK:
		quit(1)
		return
	await scene_changed
	for i in 120:
		await process_frame
	unload_current_scene()
	await create_timer(0.5).timeout
	print("Scene completed")
	quit()
