using System;
using FMOD;
using FMOD.Studio;
using UnityEngine;

namespace FMODUnity
{
	[Serializable]
	public struct EventReference
	{
		public GUID Guid;

		public bool IsNull => Guid.IsNull;
	}

	public static class RuntimeManager
	{
		public static FMOD.Studio.System StudioSystem => default;

		public static EventInstance CreateInstance(EventReference reference)
		{
			WebSound sound = WebSound.Find(reference.Guid);
			return new EventInstance { instance = sound != null ? new WebSoundInstance(sound) : null };
		}

		public static Bus GetBus(string path) => new Bus { path = path };

		public static void PlayOneShot(EventReference reference, Vector3 position = default)
		{
			EventInstance instance = CreateInstance(reference);
			instance.start();
			instance.release();
		}
	}

	public static class RuntimeUtils
	{
		public static Vector3 To3DAttributes(this Vector3 position) => position;
	}
}
