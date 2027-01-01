using System.Collections.Generic;
using System.Runtime.InteropServices;
using FMOD.Studio;
using UnityEngine;

public class WebSoundInstance
{
	private const float FadeTime = 0.5f, Overlap = 0.5f;

	private static readonly Dictionary<string, float> buses = new Dictionary<string, float>();
	private static readonly List<WebSoundInstance> playing = new List<WebSoundInstance>();
	private static readonly Stack<AudioSource> free = new Stack<AudioSource>();
	private static GameObject root;

	public readonly WebSound sound;

	private readonly WebSoundKnob knob;
	private AudioSource source, second;
	private float volume = 1f, fade = 1f, elapsed, parameter;
	private bool paused, released;

#if UNITY_WEBGL && !UNITY_EDITOR
	[DllImport("__Internal")] private static extern void SelectSoundOutput(int output);
	[DllImport("__Internal")] private static extern bool SoundBlocked();
#else
	private static void SelectSoundOutput(int output) { }
	private static bool SoundBlocked() => false;
#endif

	public PLAYBACK_STATE State { get; private set; } = PLAYBACK_STATE.STOPPED;

	public bool Exists => !released || State != PLAYBACK_STATE.STOPPED;

	public float Volume
	{
		get => volume;
		set
		{
			volume = value;
			Refresh();
		}
	}

	public WebSoundInstance(WebSound sound)
	{
		this.sound = sound;
		knob = WebSoundKnob.Find(sound.name);
	}

	[RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.BeforeSceneLoad)]
	private static void CreateRoot()
	{
		root = new GameObject("Sounds");
		root.AddComponent<Updater>();
		Object.DontDestroyOnLoad(root);
	}

	public static WebSoundInstance[] PlayingOf(WebSound sound) => playing.FindAll(instance => instance.sound == sound).ToArray();

	public static void SetBusVolume(string path, float volume)
	{
		buses[path] = volume;
		foreach (WebSoundInstance instance in playing)
		{
			instance.Refresh();
		}
	}

	public void Start()
	{
		Stop(false);
		elapsed = 0f;
		fade = 1f;
		if (sound.Takes == 0)
		{
			return;
		}
		State = PLAYBACK_STATE.PLAYING;
		playing.Add(this);
		if (!sound.loop && !sound.Long && SoundBlocked())
		{
			return;
		}
		source = Play(knob?.take ?? sound.NextTake());
		if (knob != null && knob.blended)
		{
			second = Play(1 - knob.take);
		}
		Refresh();
	}

	private AudioSource Play(int take)
	{
		AudioSource player = free.Count > 0 ? free.Pop() : NewSource();
		player.clip = sound.GetClip(take);
		player.loop = sound.loop && !sound.Long;
		player.volume = 0f;
		player.pitch = 1f;
		SelectSoundOutput(sound.CanBeMuffled ? 2 : 1);
		player.Play();
		player.pitch = 1.001f;
		player.pitch = 1f;
		SelectSoundOutput(0);
		if (paused)
		{
			player.Pause();
		}
		return player;
	}

	private static AudioSource NewSource()
	{
		GameObject holder = new GameObject("Sound");
		holder.transform.SetParent(root.transform);
		AudioSource source = holder.AddComponent<AudioSource>();
		source.playOnAwake = false;
		source.spatialBlend = 0f;
		source.ignoreListenerPause = true;
		return source;
	}

	private static void Free(ref AudioSource player)
	{
		if (player != null)
		{
			player.Stop();
			player.clip = null;
			free.Push(player);
			player = null;
		}
	}

	public void Stop(bool fadeOut)
	{
		if (State == PLAYBACK_STATE.STOPPED)
		{
			return;
		}
		if (fadeOut && source != null)
		{
			State = PLAYBACK_STATE.STOPPING;
			return;
		}
		State = PLAYBACK_STATE.STOPPED;
		playing.Remove(this);
		Free(ref source);
		Free(ref second);
		if (sound.Long && !playing.Exists(instance => instance.sound == sound))
		{
			sound.Unload();
		}
	}

	public void Release() => released = true;

	public void SetPaused(bool value)
	{
		paused = value;
		foreach (AudioSource player in new[] { source, second })
		{
			if (player != null && paused)
			{
				player.Pause();
			}
			else if (player != null)
			{
				player.UnPause();
			}
		}
	}

	public void SetParameter(float value)
	{
		parameter = value;
		Refresh();
	}

	private void Refresh()
	{
		if (source == null)
		{
			return;
		}
		float total = volume * fade;
		foreach (KeyValuePair<string, float> bus in buses)
		{
			if (sound.bus == bus.Key || sound.bus.StartsWith(bus.Key + "/"))
			{
				total *= bus.Value;
			}
		}
		float share = 1f;
		if (knob != null)
		{
			total *= knob.Volume(parameter);
			source.pitch = knob.Pitch(parameter);
			share = knob.blended ? 1f - Mathf.Clamp01(parameter) : 1f;
		}
		else if (second != null)
		{
			share = Mathf.Clamp01(elapsed / Overlap);
		}
		source.volume = total * share;
		if (second != null)
		{
			second.volume = total * (1f - share);
		}
	}

	private void Tick(float time, bool blocked)
	{
		if (paused || blocked && source != null && State == PLAYBACK_STATE.PLAYING)
		{
			return;
		}
		elapsed += time;
		if (State == PLAYBACK_STATE.STOPPING)
		{
			fade -= time / FadeTime;
		}
		if (fade <= 0f || !sound.loop && elapsed >= sound.length)
		{
			Stop(false);
			return;
		}
		if (sound.loop && sound.Long)
		{
			Overlay();
		}
		if (State == PLAYBACK_STATE.STOPPING || second != null)
		{
			Refresh();
		}
	}

	private void Overlay()
	{
		if (elapsed >= sound.length)
		{
			elapsed = 0f;
			Free(ref second);
			second = source;
			source = Play(0);
		}
		else if (second != null && elapsed > Overlap)
		{
			Free(ref second);
			Refresh();
		}
	}

	private class Updater : MonoBehaviour
	{
		private void Update()
		{
			bool blocked = SoundBlocked();
			for (int i = playing.Count - 1; i >= 0; i--)
			{
				playing[i].Tick(Time.unscaledDeltaTime, blocked);
			}
		}
	}
}
