using System;

namespace FMOD
{
	public enum RESULT
	{
		OK = 0,
		ERR_EVENT_NOTFOUND = 74
	}

	[Serializable]
	public struct GUID : IEquatable<GUID>
	{
		public int Data1;

		public int Data2;

		public int Data3;

		public int Data4;

		public bool IsNull => Data1 == 0 && Data2 == 0 && Data3 == 0 && Data4 == 0;

		public bool Equals(GUID other) => Data1 == other.Data1 && Data2 == other.Data2 && Data3 == other.Data3 && Data4 == other.Data4;

		public override bool Equals(object other) => other is GUID guid && Equals(guid);

		public override int GetHashCode() => Data1 ^ Data2 ^ Data3 ^ Data4;
	}
}

namespace FMOD.Studio
{
	public enum STOP_MODE
	{
		ALLOWFADEOUT = 0,
		IMMEDIATE = 1
	}

	public enum PLAYBACK_STATE
	{
		PLAYING = 0,
		SUSTAINING = 1,
		STOPPED = 2,
		STARTING = 3,
		STOPPING = 4
	}

	public struct System
	{
		public RESULT getEventByID(GUID id, out EventDescription description)
		{
			description = new EventDescription { sound = WebSound.Find(id) };
			return description.sound != null ? RESULT.OK : RESULT.ERR_EVENT_NOTFOUND;
		}

		public RESULT getParameterByName(string name, out float value)
		{
			value = WebSound.Muffled;
			return RESULT.OK;
		}

		public RESULT setParameterByName(string name, float value, bool ignoreSeekSpeed = false)
		{
			WebSound.Muffled = value;
			return RESULT.OK;
		}
	}

	public struct EventDescription
	{
		public WebSound sound;

		public RESULT getPath(out string path)
		{
			path = sound != null ? "event:/" + sound.name : null;
			return RESULT.OK;
		}

		public RESULT getInstanceList(out EventInstance[] instances)
		{
			instances = Array.ConvertAll(WebSoundInstance.PlayingOf(sound), playing => new EventInstance { instance = playing });
			return RESULT.OK;
		}
	}

	public struct EventInstance
	{
		public WebSoundInstance instance;

		public bool isValid() => instance != null && instance.Exists;

		public RESULT start()
		{
			instance?.Start();
			return RESULT.OK;
		}

		public RESULT stop(STOP_MODE mode)
		{
			instance?.Stop(mode == STOP_MODE.ALLOWFADEOUT);
			return RESULT.OK;
		}

		public RESULT release()
		{
			instance?.Release();
			return RESULT.OK;
		}

		public RESULT getVolume(out float volume)
		{
			volume = instance?.Volume ?? 0f;
			return RESULT.OK;
		}

		public RESULT setVolume(float volume)
		{
			if (instance != null)
			{
				instance.Volume = volume;
			}
			return RESULT.OK;
		}

		public RESULT setPaused(bool paused)
		{
			instance?.SetPaused(paused);
			return RESULT.OK;
		}

		public RESULT setParameterByName(string name, float value, bool ignoreSeekSpeed = false)
		{
			instance?.SetParameter(value);
			return RESULT.OK;
		}

		public RESULT getPlaybackState(out PLAYBACK_STATE state)
		{
			state = instance?.State ?? PLAYBACK_STATE.STOPPED;
			return RESULT.OK;
		}

		public RESULT getDescription(out EventDescription description)
		{
			description = new EventDescription { sound = instance?.sound };
			return RESULT.OK;
		}

		public RESULT set3DAttributes(UnityEngine.Vector3 position) => RESULT.OK;
	}

	public struct Bus
	{
		public string path;

		public RESULT setVolume(float volume)
		{
			WebSoundInstance.SetBusVolume(path, volume);
			return RESULT.OK;
		}
	}
}
