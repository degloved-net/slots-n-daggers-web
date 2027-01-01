using TMPro;
using UnityEngine;
using UnityEngine.Localization.Components;
using UnityEngine.UI;

public static class WebMenu
{
	public static void AddCredits(Transform screen, Button style)
	{
		TextMeshProUGUI label = style.GetComponentInChildren<TextMeshProUGUI>(includeInactive: true);
		AddLine(screen, label, "Web Port Version 0", 104f);
		TextMeshProUGUI author = AddLine(screen, label, "Port by Cirsius", 54f);
		author.raycastTarget = true;
		Button button = author.gameObject.AddComponent<Button>();
		button.navigation = new Navigation { mode = Navigation.Mode.None };
		button.onClick.AddListener(() => Application.OpenURL("https://cirsius.net"));
	}

	public static void AddGitHub(Button above)
	{
		Button button = Object.Instantiate(above, above.transform.parent);
		button.name = "Button GitHub";
		button.transform.SetSiblingIndex(above.transform.GetSiblingIndex() + 1);
		LocalizeStringEvent translation = button.GetComponentInChildren<LocalizeStringEvent>(includeInactive: true);
		TextMeshProUGUI label = translation.GetComponent<TextMeshProUGUI>();
		translation.enabled = false;
		Object.Destroy(translation);
		label.text = "GitHub";
		Navigation higher = above.navigation, own = button.navigation;
		own.selectOnUp = above;
		button.navigation = own;
		if (higher.selectOnDown != null)
		{
			Navigation lower = higher.selectOnDown.navigation;
			lower.selectOnUp = button;
			higher.selectOnDown.navigation = lower;
		}
		higher.selectOnDown = button;
		above.navigation = higher;
		button.onClick.AddListener(() => Application.OpenURL("https://github.com/degloved-net/slots-n-daggers-web"));
	}

	public static void Bob(Transform icon, float height, float offset)
	{
		Vector3 place = icon.localPosition;
		icon.localPosition = new Vector3(place.x, height, place.z);
		icon.position += Vector3.up * offset;
	}

	private static TextMeshProUGUI AddLine(Transform screen, TextMeshProUGUI style, string words, float height)
	{
		GameObject line = new GameObject(words, typeof(RectTransform)) { layer = screen.gameObject.layer };
		line.transform.SetParent(screen, worldPositionStays: false);
		TextMeshProUGUI text = line.AddComponent<TextMeshProUGUI>();
		text.font = style.font;
		text.fontSize = 48f;
		text.color = style.color;
		text.alignment = TextAlignmentOptions.BottomLeft;
		text.textWrappingMode = TextWrappingModes.NoWrap;
		text.raycastTarget = false;
		text.text = words;
		RectTransform area = text.rectTransform;
		area.anchorMin = area.anchorMax = area.pivot = Vector2.zero;
		area.anchoredPosition = new Vector2(147f, height);
		area.sizeDelta = new Vector2(260f, 48f);
		return text;
	}
}
