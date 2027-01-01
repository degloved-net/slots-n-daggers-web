using System.Runtime.InteropServices;
using UnityEngine;

public static class WebApp
{
#if UNITY_WEBGL && !UNITY_EDITOR
	[DllImport("__Internal")] public static extern void SyncFiles();
	[DllImport("__Internal")] public static extern bool IsLite();
#else
	public static void SyncFiles() { }
	public static bool IsLite() => false;
#endif

	public static Resolution[] Resolutions => new[]
	{
		new Resolution { width = Screen.width, height = Screen.height, refreshRateRatio = new RefreshRate { numerator = 60, denominator = 1 } }
	};

	[RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.BeforeSceneLoad)]
	private static void QuietLogs()
	{
		Debug.unityLogger.filterLogType = LogType.Warning;
	}
}
