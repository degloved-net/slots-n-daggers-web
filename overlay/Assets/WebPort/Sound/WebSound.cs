using System.Collections.Generic;
using System.Globalization;
using System.Runtime.InteropServices;
using FMOD;
using UnityEngine;

public class WebSound
{
	private static readonly Dictionary<GUID, WebSound> sounds = new Dictionary<GUID, WebSound>();
	private static float muffled;

	public readonly string name, bus;
	public readonly bool loop;
	public readonly float length;

	private readonly AudioClip[] clips;
	private int last = -1;

#if UNITY_WEBGL && !UNITY_EDITOR
	[DllImport("__Internal")] private static extern void MuffleSounds(float amount);
#else
	private static void MuffleSounds(float amount) { }
#endif

	public static float Muffled
	{
		get => muffled;
		set
		{
			muffled = value;
			MuffleSounds(value);
		}
	}

	public int Takes => clips.Length;

	public bool Long => length > 15f;

	public bool CanBeMuffled => bus == "bus:/Ambience" || bus == "bus:/SFX/Gameplay";

	private WebSound(string[] cells)
	{
		name = cells[1];
		bus = cells[2];
		clips = new AudioClip[int.Parse(cells[3])];
		loop = cells[4] == "1";
		length = float.Parse(cells[5], CultureInfo.InvariantCulture);
	}

	[RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.BeforeSceneLoad)]
	private static void Load()
	{
		foreach (string line in Resources.Load<TextAsset>("Sounds/sounds").text.Split('\n'))
		{
			string[] cells = line.Split('\t');
			if (cells.Length < 6)
			{
				continue;
			}
			int[] id = System.Array.ConvertAll(cells[0].Split(' '), int.Parse);
			sounds[new GUID { Data1 = id[0], Data2 = id[1], Data3 = id[2], Data4 = id[3] }] = new WebSound(cells);
		}
	}

	public static WebSound Find(GUID id) => sounds.TryGetValue(id, out WebSound sound) ? sound : null;

	public int NextTake()
	{
		int take = Random.Range(0, Takes);
		if (take == last)
		{
			take = (take + 1) % Takes;
		}
		return last = take;
	}

	public AudioClip GetClip(int take)
	{
		if (clips[take] == null)
		{
			clips[take] = Resources.Load<AudioClip>("Sounds/" + name + "~" + take);
		}
		return clips[take];
	}

	public void Unload()
	{
		for (int i = 0; i < clips.Length; i++)
		{
			if (clips[i] != null)
			{
				Resources.UnloadAsset(clips[i]);
				clips[i] = null;
			}
		}
	}
}
