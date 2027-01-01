using System.Collections.Generic;
using UnityEngine;

public class WebSoundKnob
{
	private static readonly float[] Same = { 1f, 1f, 1f, 1f, 1f };

	private static readonly Dictionary<string, WebSoundKnob> knobs = new Dictionary<string, WebSoundKnob>
	{
		["SkillCheckFill"] = new WebSoundKnob { take = 1, volumes = new[] { 0.354f, 0.596f, 0.82f, 0.93f, 1f }, pitches = Same },
		["SkillCheckAim"] = new WebSoundKnob { take = 0, volumes = Same, pitches = new[] { 1f, 1f, 1.0085f, 1.033f, 1.224f } },
		["DamageCounterTickUp"] = new WebSoundKnob
		{
			take = 1, volumes = new[] { 0.548f, 0.617f, 0.69f, 0.82f, 1f }, pitches = new[] { 0.686f, 0.755f, 0.862f, 0.942f, 1f }
		},
		["SkillCheckSpellCast"] = new WebSoundKnob { take = 0, blended = true, volumes = Same, pitches = Same }
	};

	public int take;
	public bool blended;
	private float[] volumes, pitches;

	public static WebSoundKnob Find(string sound) => knobs.TryGetValue(sound, out WebSoundKnob knob) ? knob : null;

	public float Volume(float value) => Read(volumes, value);

	public float Pitch(float value) => Read(pitches, value);

	private static float Read(float[] curve, float value)
	{
		float place = Mathf.Clamp01(value) * (curve.Length - 1);
		int before = Mathf.Min((int)place, curve.Length - 2);
		return Mathf.Lerp(curve[before], curve[before + 1], place - before);
	}
}
