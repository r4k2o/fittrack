import { Screen } from '../../../ui/kit'
import PhotosTab from './PhotosTab'

/** Progress photos as their own screen, opened from Progress and from More. */
export default function Photos() {
  return (
    <Screen back="/progress" title="Fortschrittsfotos">
      <PhotosTab />
    </Screen>
  )
}
