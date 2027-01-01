using System.Collections.Generic;
using UnityEngine;

public class SteamManager : MonoBehaviour
{
	private const string Key = "achievements";

	private HashSet<string> unlocked;

	public bool isFirstBloodUnlocked => IsUnlocked("FIRST_BLOOD");

	public bool isBlackMarketUnlocked => IsUnlocked("BLACK_MARKET");

	private HashSet<string> Unlocked => unlocked ??= new HashSet<string>(PlayerPrefs.GetString(Key).Split(','));

	private bool IsUnlocked(string achievement) => Unlocked.Contains(achievement);

	public void UnlockAchievement(string achievement)
	{
		if (Unlocked.Add(achievement))
		{
			PlayerPrefs.SetString(Key, string.Join(",", Unlocked));
			PlayerPrefs.Save();
		}
	}

	public void UnlockFirstBlood() => UnlockAchievement("FIRST_BLOOD");

	public void UnlockBlackMarket() => UnlockAchievement("BLACK_MARKET");

	public void WipeStats()
	{
		Unlocked.Clear();
		PlayerPrefs.DeleteKey(Key);
	}
}
